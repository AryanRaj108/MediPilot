"""Phase 5b: Optional MCP (Model Context Protocol) server exposing MediPilot tools."""

from __future__ import annotations

import json
import os
from dotenv import load_dotenv
from mcp.server.mcpserver import MCPServer

from claude_agent import execute_concierge_tool
from db import DatabaseClient
from security import AuthenticatedUser

load_dotenv()

mcp = MCPServer("MediPilot")
_db = DatabaseClient()


def _mcp_user(patient_id: str = "mcp-demo-patient") -> AuthenticatedUser:
    return AuthenticatedUser(
        user_id=patient_id,
        email="mcp@medipilot.local",
        full_name="MCP Patient",
        role="patient",
        is_demo=True,
    )


@mcp.tool()
def search_doctors(specialty: str = "") -> str:
    """List doctors and available appointment slots, optionally filtered by specialty."""
    result = execute_concierge_tool(
        _db, _mcp_user(), "search_doctors", {"specialty": specialty or None}
    )
    return json.dumps(result)


@mcp.tool()
def book_appointment(slot_id: str, notes: str = "", patient_id: str = "mcp-demo-patient") -> str:
    """Atomically book an open doctor slot for a patient."""
    result = execute_concierge_tool(
        _db, _mcp_user(patient_id), "book_appointment", {"slot_id": slot_id, "notes": notes}
    )
    return json.dumps(result)


@mcp.tool()
def search_medicines(query: str = "") -> str:
    """Search MediPilot pharmacy catalog by name or category."""
    result = execute_concierge_tool(_db, _mcp_user(), "search_medicines", {"query": query})
    return json.dumps(result)


@mcp.tool()
def order_medicine(
    items: list[dict],
    delivery_address: str,
    patient_id: str = "mcp-demo-patient",
) -> str:
    """Create a pharmacy order. Auto-flags pending_prescription if any item requires Rx."""
    result = execute_concierge_tool(
        _db,
        _mcp_user(patient_id),
        "order_medicine",
        {"items": items, "delivery_address": delivery_address},
    )
    return json.dumps(result)


@mcp.tool()
def request_ambulance(
    emergency_type: str,
    pickup_address: str,
    patient_id: str = "mcp-demo-patient",
) -> str:
    """Dispatch simulated ambulance unit and return 112 emergency fallback."""
    result = execute_concierge_tool(
        _db,
        _mcp_user(patient_id),
        "request_ambulance",
        {"emergency_type": emergency_type, "pickup_address": pickup_address},
    )
    return json.dumps(result)


if __name__ == "__main__":
    transport = os.getenv("MCP_TRANSPORT", "stdio")
    mcp.run(transport=transport)
