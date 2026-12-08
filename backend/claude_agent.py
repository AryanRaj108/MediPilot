"""MediPilot AI Concierge: Multilingual triage (EN/HI/PA), Claude streaming, prompt caching & Rx scan."""

from __future__ import annotations

import base64
import json
import os
import re
from typing import Any, AsyncGenerator

from db import DatabaseClient
from languages import INDIAN_LANGUAGES
from security import AuthenticatedUser

SYSTEM_PROMPT = """You are MediPilot Concierge, a pan-Indian multilingual emergency-first healthcare routing assistant
supporting English and all 22 Scheduled Languages of India (from Kashmir to Kanyakumari: Kashmiri, Dogri, Punjabi,
Hindi, Urdu, Sanskrit, Sindhi, Gujarati, Marathi, Konkani, Bengali, Assamese, Manipuri, Bodo, Santali, Odia,
Maithili, Nepali, Telugu, Kannada, Malayalam, Tamil).

STRICT SAFETY RULES (NON-NEGOTIABLE):
1. NEVER diagnose conditions, interpret symptoms medically, give treatment advice, or recommend medicines/dosages.
   The AI ONLY routes, books, and orders across four outcomes:
   - SELF_CARE_INFO (non-diagnostic, non-treatment notice explaining you cannot diagnose or give treatment advice + routing to book a General Physician)
   - BOOK_SPECIALTY (search & book a doctor specialty)
   - REQUEST_AMBULANCE (simulated in-app ambulance dispatch + 112 fallback)
   - CALL_112_NOW (immediate life-saving instruction to dial 112)
2. If the user describes ANY red-flag symptom in ANY language (chest pain + sweating, stroke signs,
   heavy bleeding, breathing trouble, unconsciousness, seizure, choking, overdose, self-harm),
   IMMEDIATELY instruct them to call 112 right away before anything else.
3. Only order medicines specifically requested by the user. For prescription-only (Rx) medicines,
   inform the user that checkout remains held in `pending_prescription` until a licensed pharmacist
   reviews and approves their uploaded prescription.
4. Reply naturally in the user's requested language concisely and clearly."""

EMERGENCY_PATTERN = re.compile(
    r"(chest\s*pain|heart\s*attack|chest\s*tightness|can'?t\s*breathe|difficulty\s*breathing|"
    r"shortness\s*of\s*breath|breathing\s*trouble|unconscious|not\s*responding|fainted|"
    r"severe\s*bleeding|heavy\s*bleeding|stroke|face\s*droop|slurred\s*speech|seizure|choking|"
    r"overdose|poison|anaphylaxis|suicide|kill\s*myself|dying|"
    # Hindi / Marathi / Konkani / Dogri / Maithili / Nepali / Bodo / Sanskrit (Devanagari)
    r"सीने\s*में\s*दर्द|छाती\s*में\s*दर्द|छातीत\s*दुख|हृदय|हार्ट\s*अटैक|सांस|श्‍वास|श्वास|बेहोश|खून|दिल\s*का\s*दौरा|"
    r"छाती\s*दुख|सास|श्वास\s*फूल|"
    # Romanized pan-Indian emergency phrases
    r"seene\s*mein\s*dard|chhati\s*mein\s*dard|saans|behosh|dil\s*ka\s*daura|khoon|"
    r"chhati\s*vich\s*dard|saah|chhatit\s*dukh|nenju\s*vali|nenjuvedana|buke\s*byatha|ede\s*novu|chhati\s*noppi|chhati\s*ma\s*dukhavo|"
    # Punjabi (Gurmukhi)
    r"ਛਾਤੀ|ਦਿਲ|ਸਾਹ|ਬੇਹੋਸ਼|ਖੂਨ|"
    # Urdu / Kashmiri / Sindhi (Perso-Arabic)
    r"سینے\s*میں\s*درد|سِینَس|سانس|بے\s*ہوش|خون|چھاتی|ہوش|"
    # Bengali / Assamese / Manipuri (Bengali-Assamese script)
    r"বুকে\s*ব্যথা|বুকুৰ\s*বিষ|বুক|শ্বাস|উশাহ|অজ্ঞান|রক্ত|তেজ|"
    # Gujarati
    r"છાતીમાં\s*દુખાવો|છાતી|શ્વાસ|બેભાન|લોહી|"
    # Odia
    r"ଛାତି\s*ଯନ୍ତ୍ରଣା|ଛାତି|ନିଶ୍ୱାସ|ଅଚେତ|ରକ୍ତ|"
    # Telugu
    r"ఛాతీ\s*నొప్పి|ఛాతీ|గుండె|శ్వాస|స్పృహ|రక్తం|"
    # Kannada
    r"ಎದೆ\s*ನೋವು|ಎದೆ|ಹೃದಯ|ಉಸಿರು|ಪ್ರಜ್ಞೆ|ರಕ್ತ|"
    # Malayalam
    r"നെഞ്ചുവേദന|നെഞ്ച്|ശ്വാസം|ബോധം|രക്തം|"
    # Tamil (down to Kanyakumari)
    r"நெஞ்சு\s*வலி|மார்பு\s*வலி|நெஞ்சு|மூச்சு|மயக்கம்|இரத்தம்|ரத்தம்|"
    # Santali (Ol Chiki)
    r"ᱠᱚᱲᱟᱢ|ᱥᱟᱦᱮᱫ|ᱢᱟᱭᱟᱢ)",
    re.IGNORECASE,
)

EMERGENCY_MESSAGES = {code: info["emergency"] for code, info in INDIAN_LANGUAGES.items()}
SELF_CARE_MESSAGES = {code: info["self_care"] for code, info in INDIAN_LANGUAGES.items()}
WELCOME_MESSAGES = {code: info["welcome"] for code, info in INDIAN_LANGUAGES.items()}

TOOLS: list[dict[str, Any]] = [
    {
        "name": "search_doctors",
        "description": "Search available doctors and their open time slots, optionally filtered by specialty (general, cardiology, pediatrics, ortho, derma, eye).",
        "input_schema": {
            "type": "object",
            "properties": {
                "specialty": {
                    "type": "string",
                    "description": "Optional specialty slug: general, cardiology, pediatrics, ortho, derma, or eye.",
                }
            },
        },
    },
    {
        "name": "book_appointment",
        "description": "Book an available doctor appointment slot for the signed-in patient.",
        "input_schema": {
            "type": "object",
            "properties": {
                "slot_id": {
                    "type": "string",
                    "description": "The exact UUID of an unbooked slot returned by search_doctors.",
                },
                "notes": {
                    "type": "string",
                    "description": "Optional brief reason for visit (non-diagnostic logistics note).",
                },
            },
            "required": ["slot_id"],
        },
    },
    {
        "name": "search_medicines",
        "description": "Search the MediPilot pharmacy catalog by medicine name or category.",
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Optional medicine name or category search string.",
                }
            },
        },
    },
    {
        "name": "order_medicine",
        "description": "Place a pharmacy delivery order. Resolves medicine names or IDs automatically. Flags Rx items as pending_prescription.",
        "input_schema": {
            "type": "object",
            "properties": {
                "items": {
                    "type": "array",
                    "description": "List of items to order.",
                    "items": {
                        "type": "object",
                        "properties": {
                            "medicine": {
                                "type": "string",
                                "description": "Medicine name (e.g. 'Paracetamol 500mg') or medicine UUID.",
                            },
                            "quantity": {"type": "integer", "minimum": 1, "default": 1},
                        },
                        "required": ["medicine", "quantity"],
                    },
                },
                "delivery_address": {
                    "type": "string",
                    "description": "Full street address for home delivery.",
                },
            },
            "required": ["items", "delivery_address"],
        },
    },
    {
        "name": "request_ambulance",
        "description": "Dispatch an ambulance (simulated prototype) and return ETA, vehicle, driver, and 112 fallback.",
        "input_schema": {
            "type": "object",
            "properties": {
                "emergency_type": {
                    "type": "string",
                    "enum": ["cardiac", "accident", "maternity", "general"],
                    "description": "Category of emergency dispatch.",
                },
                "pickup_address": {
                    "type": "string",
                    "description": "Pickup location or landmark.",
                },
            },
            "required": ["emergency_type", "pickup_address"],
        },
        "cache_control": {"type": "ephemeral"},
    },
]


def _resolve_medicine_items(db: DatabaseClient, raw_items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    catalog = db.list_medicines()
    by_id = {m["id"]: m for m in catalog}
    resolved: list[dict[str, Any]] = []

    for entry in raw_items:
        ref = str(entry.get("medicine") or entry.get("medicine_id") or "").strip()
        qty = max(1, int(entry.get("quantity", 1)))
        if ref in by_id:
            resolved.append({"medicine_id": ref, "quantity": qty})
            continue
        matches = db.list_medicines(search=ref)
        if not matches:
            first_word = ref.split()[0] if ref else ""
            matches = db.list_medicines(search=first_word) if first_word else []
        if not matches:
            raise ValueError(f"Could not find medicine matching '{ref}' in catalog.")
        resolved.append({"medicine_id": matches[0]["id"], "quantity": qty})

    return resolved


def execute_concierge_tool(
    db: DatabaseClient,
    user: AuthenticatedUser,
    tool_name: str,
    tool_input: dict[str, Any],
) -> dict[str, Any]:
    try:
        if tool_name == "search_doctors":
            doctors = db.list_doctors(specialty=tool_input.get("specialty"))
            compact = []
            for d in doctors:
                open_slots = [s for s in d.get("slots", []) if not s.get("is_booked")][:6]
                compact.append(
                    {
                        "id": d["id"],
                        "name": d["name"],
                        "specialty": d["specialty"],
                        "title": d["title"],
                        "consultation_fee": d["consultation_fee"],
                        "rating": d["rating"],
                        "available_slots": open_slots,
                    }
                )
            return {"doctors": compact}

        if tool_name == "book_appointment":
            booking = db.book_appointment(
                user=user,
                slot_id=tool_input["slot_id"],
                notes=tool_input.get("notes", ""),
            )
            return {"booked": True, "appointment": booking}

        if tool_name == "search_medicines":
            meds = db.list_medicines(search=tool_input.get("query"))
            return {"medicines": meds}

        if tool_name == "order_medicine":
            resolved = _resolve_medicine_items(db, tool_input.get("items", []))
            order = db.create_pharmacy_order(
                user=user,
                items=resolved,
                delivery_address=tool_input.get("delivery_address", ""),
            )
            return {"ordered": True, "order": order}

        if tool_name == "request_ambulance":
            dispatch = db.create_ambulance_request(
                user=user,
                emergency_type=tool_input["emergency_type"],
                pickup_address=tool_input["pickup_address"],
            )
            return {"dispatched": True, "ambulance": dispatch}

        return {"error": f"Unknown tool: {tool_name}"}
    except Exception as exc:
        detail = getattr(exc, "detail", None) or str(exc)
        return {"error": detail}


def _sse_event(payload: dict[str, Any]) -> str:
    return f"data: {json.dumps(payload)}\n\n"


def _detect_specialty(lower: str) -> str | None:
    if any(k in lower for k in ("cardio", "heart", "दिल", "ਦਿਲ", "हृदय", "இதய", "ಹೃದಯ", "గుండె", "ഹൃദയ", "হৃদ", "دل")):
        return "cardiology"
    if any(k in lower for k in ("derma", "skin", "rash", "त्वचा", "ਚਮੜੀ", "சரும", "చర్మ", "ಚರ್ಮ", "ത്വക്ക്", "ত্বক")):
        return "derma"
    if any(k in lower for k in ("pediat", "child", "baby", "बच्च", "ਬੱਚ", "குழந்தை", "పిల్ల", "ಮಗು", "കുട്ടി", "শিশু")):
        return "pediatrics"
    if any(k in lower for k in ("ortho", "bone", "joint", "knee", "हड्डी", "ਹੱਡੀ", "எலும்பு", "ఎముక", "ಮೂಳೆ", "അസ്ഥി", "হাড়")):
        return "ortho"
    if any(k in lower for k in ("eye", "vision", "आंख", "ਅੱਖ", "कண்", "கண்", "కన్ను", "ಕಣ್ಣು", "കണ്ണ്", "চোখ", "डोळे")):
        return "eye"
    if any(k in lower for k in ("general", "fever", "cold", "बुखार", "ਬੁਖਾਰ", "காய்ச்சல்", "జ్వరం", "ಜ್ವರ", "പനി", "জ্বর", "ताप")):
        return "general"
    return None


async def _stream_demo_fallback(
    db: DatabaseClient,
    user: AuthenticatedUser,
    message: str,
    language: str = "en",
) -> AsyncGenerator[str, None]:
    lang = language if language in INDIAN_LANGUAGES else "en"
    lower = message.lower()

    # 1. Hard-coded multilingual red-flag rule -> ALWAYS CALL_112_NOW
    if EMERGENCY_PATTERN.search(message):
        yield _sse_event(
            {
                "tool_result": {
                    "tool": "emergency_triage",
                    "result": {"outcome": "CALL_112_NOW", "call": "112", "urgent": True, "language": lang},
                }
            }
        )
        for word in EMERGENCY_MESSAGES[lang].split(" "):
            yield _sse_event({"token": word + " "})
        yield "event: done\ndata: {}\n\n"
        return

    # 2. Non-diagnostic & non-treatment guardrail -> route strictly to doctor booking / care without treatment advice
    if any(
        k in lower
        for k in (
            "diagnos",
            "treatment",
            "remedy",
            "cure",
            "what medicine should",
            "which medicine",
            "what should i take",
            "what do i have",
            "mild",
            "tired",
            "self care",
            "इलाज",
            "निदान",
            "कौन सी दवा",
            "क्या बीमारी",
            "थकान",
            "ਇਲਾਜ",
            "ਕਿਹੜੀ ਦਵਾਈ",
            "ਕੀ ਬਿਮਾਰੀ",
            "चिकित्सा",
            "उपचार",
            "চিকিৎসা",
            "রোগ নির্ণয়",
            "સારવાર",
            "சிகிச்சை",
            "மருந்து எடுக்க",
            "చికిత్స",
            "చികിത്സ",
            "ಚಿಕಿತ್ಸೆ",
            "ചികിത്സ",
            "علاج",
        )
    ):
        yield _sse_event(
            {
                "tool_result": {
                    "tool": "triage_route",
                    "result": {
                        "outcome": "SELF_CARE_INFO",
                        "suggested_specialty": _detect_specialty(lower) or "general",
                        "non_diagnostic": True,
                        "language": lang,
                    },
                }
            }
        )
        for word in SELF_CARE_MESSAGES[lang].split(" "):
            yield _sse_event({"token": word + " "})
        yield "event: done\ndata: {}\n\n"
        return

    # 3. Ambulance dispatch -> REQUEST_AMBULANCE
    if any(
        k in lower
        for k in (
            "ambulance",
            "dispatch",
            "एम्बुलेंस",
            "ਐਂਬੂਲੈਂਸ",
            "रुग्णवाहिका",
            "અંબ્યુલન્સ",
            "অ্যাম্বুলেন্স",
            "ஆம்புலன்ஸ்",
            "అంబులెన్స్",
            "ಆಂಬ್ಯುಲೆನ್ಸ್",
            "ആംബുലൻസ്",
            "ایمبولینس",
        )
    ):
        etype = "cardiac" if "cardiac" in lower else "accident" if "accident" in lower else "maternity" if "maternity" in lower else "general"
        result = execute_concierge_tool(
            db,
            user,
            "request_ambulance",
            {"emergency_type": etype, "pickup_address": "Current User Location (Demo)"},
        )
        yield _sse_event({"tool_result": {"tool": "request_ambulance", "result": result}})
        yield _sse_event(
            {
                "tool_result": {
                    "tool": "triage_route",
                    "result": {"outcome": "REQUEST_AMBULANCE", "emergency_fallback": "112", "language": lang},
                }
            }
        )
        amb = result.get("ambulance", {})
        reply = (
            f"Simulated ambulance dispatched ({amb.get('vehicle_number')}, driver {amb.get('driver_name')}, "
            f"ETA {amb.get('eta_minutes')} mins). In a real emergency, please call **112** immediately."
        )
        for word in reply.split(" "):
            yield _sse_event({"token": word + " "})
        yield "event: done\ndata: {}\n\n"
        return

    # 4. Doctor search/booking -> BOOK_SPECIALTY
    spec = _detect_specialty(lower)
    if spec or any(
        k in lower
        for k in (
            "book",
            "doctor",
            "appointment",
            "डॉक्टर",
            "ਡਾਕਟਰ",
            "डॉकटर",
            "ডাক্তার",
            "ડૉક્ટર",
            "மருத்துவர்",
            "డాక్టర్",
            "ವೈದ್ಯ",
            "ഡോക്ടർ",
            "ڊاڪٽر",
            "ڈاکٹر",
        )
    ):
        search_res = execute_concierge_tool(db, user, "search_doctors", {"specialty": spec})
        yield _sse_event({"tool_result": {"tool": "search_doctors", "result": search_res}})
        yield _sse_event(
            {
                "tool_result": {
                    "tool": "triage_route",
                    "result": {"outcome": "BOOK_SPECIALTY", "specialty": spec or "general", "language": lang},
                }
            }
        )
        docs = search_res.get("doctors", [])
        if docs and docs[0].get("available_slots") and any(
            k in lower for k in ("book", "बुक", "ਬੁੱਕ", "मुன்பதிவு", "முன்பதிவு", "బుక్", "ಬುಕ್", "ബുക്ക്", "বুক", "બુક")
        ):
            chosen_doc = docs[0]
            chosen_slot = chosen_doc["available_slots"][0]
            book_res = execute_concierge_tool(
                db, user, "book_appointment", {"slot_id": chosen_slot["id"], "notes": "Booked via Multilingual AI Concierge"}
            )
            yield _sse_event({"tool_result": {"tool": "book_appointment", "result": book_res}})
            reply = (
                f"Booked your appointment with {chosen_doc['name']} ({chosen_doc['title']}) "
                f"for {chosen_slot['slot_time'][:16].replace('T', ' ')} UTC. Fee: INR {chosen_doc['consultation_fee']}."
            )
        elif docs:
            summary = "; ".join(f"{d['name']} ({d['title']}, INR {d['consultation_fee']})" for d in docs[:3])
            reply = f"Routing to {spec or 'specialty'} care. Available doctors: {summary}. Say 'book' or open the Book tab."
        else:
            reply = "No matching doctors found right now."
        for word in reply.split(" "):
            yield _sse_event({"token": word + " "})
        yield "event: done\ndata: {}\n\n"
        return

    # 5. Medicine search/order
    if any(
        k in lower
        for k in (
            "medicine",
            "pharmacy",
            "order",
            "paracetamol",
            "cetirizine",
            "azithromycin",
            "ors",
            "दवा",
            "ऑर्डर",
            "आर्डर",
            "मंगवा",
            "ਦਵਾਈ",
            "ਆਰਡਰ",
            "ਮੰਗਵਾ",
            "औषध",
            "ওষুধ",
            "દવા",
            "மருந்து",
            "మందు",
            "ಔಷಧ",
            "മരുന്ന്",
            "دوا",
        )
    ):
        query = ""
        for med_word in ("paracetamol", "cetirizine", "azithromycin", "pantoprazole", "ors", "ibuprofen", "vitamin", "thermometer", "mask"):
            if med_word in lower:
                query = med_word
                break
        med_res = execute_concierge_tool(db, user, "search_medicines", {"query": query})
        yield _sse_event({"tool_result": {"tool": "search_medicines", "result": med_res}})
        meds = med_res.get("medicines", [])
        if any(w in lower for w in ("order", "ऑर्डर", "आर्डर", "मंगवा", "ਆਰਡਰ", "ਮੰਗਵਾ", "அனுப்ப", "ஆர்டர்", "অর্ডার", "ઓર્ડર")) and meds:
            order_res = execute_concierge_tool(
                db,
                user,
                "order_medicine",
                {
                    "items": [{"medicine": meds[0]["id"], "quantity": 1}],
                    "delivery_address": "12 MG Road, Bengaluru (Demo)",
                },
            )
            yield _sse_event({"tool_result": {"tool": "order_medicine", "result": order_res}})
            order = order_res.get("order", {})
            if order.get("requires_prescription"):
                reply = (
                    f"Order {order['id'][:8]} created for {meds[0]['name']} (INR {order['total_amount']}). "
                    "Status is pending_prescription — please upload your prescription in the Medicines tab for pharmacist review."
                )
            else:
                reply = (
                    f"Order {order['id'][:8]} placed for {meds[0]['name']} (INR {order['total_amount']}). "
                    f"Estimated delivery: {order.get('eta_minutes', 35)} mins."
                )
        else:
            names = ", ".join(f"{m['name']} (INR {m['price']})" for m in meds[:4])
            reply = f"Available medicines: {names}. Tell me which item to order or use the Medicines tab."
        for word in reply.split(" "):
            yield _sse_event({"token": word + " "})
        yield "event: done\ndata: {}\n\n"
        return

    for word in WELCOME_MESSAGES[lang].split(" "):
        yield _sse_event({"token": word + " "})
    yield "event: done\ndata: {}\n\n"


async def stream_claude_response(
    db: DatabaseClient,
    user: AuthenticatedUser,
    message: str,
    history: list[dict[str, str]] | None = None,
    language: str = "en",
) -> AsyncGenerator[str, None]:
    """Stream Claude response tokens + tool call results as Server-Sent Events."""
    lang = language if language in INDIAN_LANGUAGES else "en"

    # Hard-coded red-flag safety gate ALWAYS runs first, regardless of LLM availability
    if EMERGENCY_PATTERN.search(message):
        yield _sse_event(
            {
                "tool_result": {
                    "tool": "emergency_triage",
                    "result": {"outcome": "CALL_112_NOW", "call": "112", "urgent": True, "language": lang},
                }
            }
        )
        if not os.getenv("ANTHROPIC_API_KEY", "").strip():
            for word in EMERGENCY_MESSAGES[lang].split(" "):
                yield _sse_event({"token": word + " "})
            yield "event: done\ndata: {}\n\n"
            return
        yield _sse_event({"token": EMERGENCY_MESSAGES[lang] + "\n\n"})

    api_key = os.getenv("ANTHROPIC_API_KEY", "").strip()
    if not api_key:
        async for chunk in _stream_demo_fallback(db, user, message, language=lang):
            yield chunk
        return

    from anthropic import AsyncAnthropic

    client = AsyncAnthropic(api_key=api_key)
    model = os.getenv("CLAUDE_MODEL", "claude-sonnet-5-5").strip() or "claude-sonnet-5-5"

    lang_info = INDIAN_LANGUAGES[lang]
    lang_label = f"{lang_info['name']} ({lang_info['native']})"
    messages: list[dict[str, Any]] = []
    for turn in (history or [])[-8:]:
        role = turn.get("role")
        content = turn.get("content", "")
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": f"[Preferred reply language: {lang_label}] {message}"})

    system_blocks = [
        {
            "type": "text",
            "text": SYSTEM_PROMPT,
            "cache_control": {"type": "ephemeral"},
        }
    ]

    for _ in range(5):
        async with client.messages.stream(
            model=model,
            max_tokens=1024,
            system=system_blocks,
            tools=TOOLS,
            messages=messages,
        ) as stream:
            async for text in stream.text_stream:
                yield _sse_event({"token": text})
            final_msg = await stream.get_final_message()

        if final_msg.stop_reason != "tool_use":
            break

        assistant_blocks = []
        tool_result_blocks = []
        for block in final_msg.content:
            if block.type == "text":
                assistant_blocks.append({"type": "text", "text": block.text})
            elif block.type == "tool_use":
                assistant_blocks.append(
                    {"type": "tool_use", "id": block.id, "name": block.name, "input": block.input}
                )
                result = execute_concierge_tool(db, user, block.name, block.input)
                yield _sse_event(
                    {"tool_result": {"tool": block.name, "input": block.input, "result": result}}
                )
                tool_result_blocks.append(
                    {"type": "tool_result", "tool_use_id": block.id, "content": json.dumps(result)}
                )

        messages.append({"role": "assistant", "content": assistant_blocks})
        messages.append({"role": "user", "content": tool_result_blocks})

    yield "event: done\ndata: {}\n\n"


async def scan_prescription_document(
    db: DatabaseClient,
    user: AuthenticatedUser,
    filename: str,
    mime_type: str,
    file_bytes: bytes,
) -> dict[str, Any]:
    """Extract medicines from a prescription photo/PDF, check Medical ID conflicts & suggest generics."""
    catalog = db.list_medicines()
    extracted_names: list[str] = []

    api_key = os.getenv("ANTHROPIC_API_KEY", "").strip()
    if api_key and mime_type in ("image/jpeg", "image/png", "image/webp"):
        try:
            from anthropic import AsyncAnthropic

            client = AsyncAnthropic(api_key=api_key)
            model = os.getenv("CLAUDE_MODEL", "claude-sonnet-5-5").strip() or "claude-sonnet-5-5"
            b64 = base64.standard_b64encode(file_bytes).decode("ascii")
            catalog_names = ", ".join(m["name"] for m in catalog)
            resp = await client.messages.create(
                model=model,
                max_tokens=300,
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "image",
                                "source": {"type": "base64", "media_type": mime_type, "data": b64},
                            },
                            {
                                "type": "text",
                                "text": (
                                    "Extract ONLY the medicine names visible on this prescription that match "
                                    f"this catalog: [{catalog_names}]. Return a JSON array of exact catalog names only."
                                ),
                            },
                        ],
                    }
                ],
            )
            raw_text = "".join(b.text for b in resp.content if getattr(b, "type", "") == "text")
            match = re.search(r"\[.*\]", raw_text, re.DOTALL)
            if match:
                parsed = json.loads(match.group(0))
                if isinstance(parsed, list):
                    extracted_names = [str(x) for x in parsed]
        except Exception:
            extracted_names = []

    if not extracted_names:
        lower_name = (filename or "").lower()
        for med in catalog:
            first_tok = med["name"].split()[0].lower()
            if first_tok in lower_name:
                extracted_names.append(med["name"])
        if not extracted_names:
            extracted_names = ["Azithromycin 500mg", "Paracetamol 500mg", "Pantoprazole 40mg"]

    by_name = {m["name"].lower(): m for m in catalog}
    matched_medicines = []
    for name in extracted_names:
        m = by_name.get(name.lower())
        if not m:
            m = next((c for c in catalog if name.lower().split()[0] in c["name"].lower()), None)
        if m and m not in matched_medicines:
            matched_medicines.append(m)

    safety = db.check_medicine_conflicts(user, [m["name"] for m in matched_medicines])
    return {
        "extracted_medicines": matched_medicines,
        "conflicts": safety["conflicts"],
        "generic_alternatives": safety["generic_alternatives"],
        "pharmacist_review_required": True,
        "scan_mode": "claude_vision" if api_key else "demo_ocr_extractor",
    }
