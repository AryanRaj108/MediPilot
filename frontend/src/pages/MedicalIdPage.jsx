import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Copy,
  HeartPulse,
  Plus,
  QrCode,
  Save,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']

export function MedicalIdPage() {
  const { user } = useAuth()
  const { pushToast } = useToast()

  const [form, setForm] = useState({
    blood_group: 'O+',
    allergies: '',
    conditions: '',
    current_medicines: '',
    abha_id: '',
    emergency_contacts: [{ name: '', phone: '', relation: 'Family' }],
    share_token: '',
  })
  const [saving, setSaving] = useState(false)
  const [family, setFamily] = useState([])
  const [newMember, setNewMember] = useState({
    full_name: '',
    relation: 'Parent',
    age: '',
    blood_group: 'B+',
    allergies: '',
  })

  const loadData = useCallback(async () => {
    if (!user) return
    try {
      const [midRes, famRes] = await Promise.all([api('/medical-id'), api('/family-profiles')])
      const m = midRes.medical_id
      setForm({
        blood_group: m.blood_group || 'O+',
        allergies: m.allergies || '',
        conditions: m.conditions || '',
        current_medicines: m.current_medicines || '',
        abha_id: m.abha_id || '',
        emergency_contacts:
          m.emergency_contacts?.length > 0
            ? m.emergency_contacts
            : [{ name: '', phone: '', relation: 'Family' }],
        share_token: m.share_token || '',
      })
      setFamily(famRes.profiles || [])
    } catch (err) {
      pushToast(err.message || 'Could not load Medical ID.', 'error')
    }
  }, [user, pushToast])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleSaveMedicalId = async () => {
    setSaving(true)
    try {
      const cleanContacts = form.emergency_contacts.filter((c) => c.name.trim() && c.phone.trim())
      const res = await api('/medical-id', {
        method: 'PUT',
        body: JSON.stringify({
          blood_group: form.blood_group,
          allergies: form.allergies.trim(),
          conditions: form.conditions.trim(),
          current_medicines: form.current_medicines.trim(),
          abha_id: form.abha_id.trim(),
          emergency_contacts: cleanContacts,
        }),
      })
      setForm((p) => ({ ...p, share_token: res.medical_id.share_token }))
      pushToast('Medical ID & QR card saved! Rx conflict checks will use this.', 'success')
    } catch (err) {
      pushToast(err.message || 'Could not save Medical ID.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleAddFamily = async () => {
    if (!newMember.full_name.trim()) {
      pushToast('Enter family member name.', 'error')
      return
    }
    try {
      await api('/family-profiles', {
        method: 'POST',
        body: JSON.stringify({
          ...newMember,
          age: newMember.age ? Number(newMember.age) : null,
        }),
      })
      setNewMember({ full_name: '', relation: 'Parent', age: '', blood_group: 'B+', allergies: '' })
      pushToast('Family profile added!', 'success')
      loadData()
    } catch (err) {
      pushToast(err.message || 'Failed to add family profile.', 'error')
    }
  }

  const handleDeleteFamily = async (id) => {
    try {
      await api(`/family-profiles/${id}`, { method: 'DELETE' })
      loadData()
    } catch (err) {
      pushToast(err.message || 'Could not delete profile.', 'error')
    }
  }

  const shareUrl = form.share_token
    ? `${window.location.origin}/medical-id/card/${form.share_token}`
    : ''

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display font-black text-2xl sm:text-3xl text-[#06283D] dark:text-white">
          Medical ID, Emergency QR &amp; Family Profiles
        </h1>
        <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85 mt-1">
          Paramedics can scan your QR code in an emergency, and Rx Scan checks your allergies
          automatically.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Medical ID Form */}
        <section className="lg:col-span-2 rounded-2xl bg-white/85 dark:bg-[#072C42]/85 backdrop-blur-xl p-6 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-xl space-y-4">
          <h2 className="font-display font-bold text-lg text-[#06283D] dark:text-white flex items-center gap-2">
            <HeartPulse className="w-5 h-5 text-[#D7263D] dark:text-[#FB7185]" />
            Personal Emergency Medical ID
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-semibold text-[#06283D] dark:text-[#CCFBF1]">
              Blood Group
              <select
                value={form.blood_group}
                onChange={(e) => setForm((p) => ({ ...p, blood_group: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2.5 text-sm text-[#06283D] dark:text-white"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-[#06283D] dark:text-[#CCFBF1]">
              ABHA Health ID (Optional 14-digit)
              <input
                type="text"
                value={form.abha_id}
                onChange={(e) => setForm((p) => ({ ...p, abha_id: e.target.value }))}
                placeholder="e.g., 12-3456-7890-1234"
                className="mt-1 w-full rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2.5 text-sm text-[#06283D] dark:text-white"
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-[#06283D] dark:text-[#CCFBF1]">
            Allergies (used for Rx conflict alerts — e.g., Penicillin, Amoxicillin, NSAID)
            <input
              type="text"
              value={form.allergies}
              onChange={(e) => setForm((p) => ({ ...p, allergies: e.target.value }))}
              placeholder="e.g., Penicillin, Ibuprofen, Peanuts"
              className="mt-1 w-full rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2.5 text-sm text-[#06283D] dark:text-white"
            />
          </label>

          <label className="block text-xs font-semibold text-[#06283D] dark:text-[#CCFBF1]">
            Chronic Conditions (e.g., Hypertension, Diabetes, Asthma)
            <input
              type="text"
              value={form.conditions}
              onChange={(e) => setForm((p) => ({ ...p, conditions: e.target.value }))}
              placeholder="e.g., Type 2 Diabetes, Hypertension"
              className="mt-1 w-full rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2.5 text-sm text-[#06283D] dark:text-white"
            />
          </label>

          <label className="block text-xs font-semibold text-[#06283D] dark:text-[#CCFBF1]">
            Current Daily Medicines
            <input
              type="text"
              value={form.current_medicines}
              onChange={(e) => setForm((p) => ({ ...p, current_medicines: e.target.value }))}
              placeholder="e.g., Metformin 500mg, Amlodipine 5mg"
              className="mt-1 w-full rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2.5 text-sm text-[#06283D] dark:text-white"
            />
          </label>

          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#06283D] dark:text-[#CCFBF1]">
                Emergency Contacts (for One-Tap SOS SMS / WhatsApp)
              </span>
              <button
                type="button"
                onClick={() =>
                  setForm((p) => ({
                    ...p,
                    emergency_contacts: [
                      ...p.emergency_contacts,
                      { name: '', phone: '', relation: 'Family' },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0E7C7B] dark:text-[#5EEAD4]"
              >
                <Plus className="w-3.5 h-3.5" /> Add Contact
              </button>
            </div>

            {form.emergency_contacts.map((c, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={c.name}
                  onChange={(e) => {
                    const next = [...form.emergency_contacts]
                    next[idx] = { ...next[idx], name: e.target.value }
                    setForm((p) => ({ ...p, emergency_contacts: next }))
                  }}
                  placeholder="Contact name"
                  className="rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2 text-xs text-[#06283D] dark:text-white"
                />
                <input
                  type="tel"
                  value={c.phone}
                  onChange={(e) => {
                    const next = [...form.emergency_contacts]
                    next[idx] = { ...next[idx], phone: e.target.value }
                    setForm((p) => ({ ...p, emergency_contacts: next }))
                  }}
                  placeholder="+91 98765 43210"
                  className="rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2 text-xs text-[#06283D] dark:text-white"
                />
                <input
                  type="text"
                  value={c.relation}
                  onChange={(e) => {
                    const next = [...form.emergency_contacts]
                    next[idx] = { ...next[idx], relation: e.target.value }
                    setForm((p) => ({ ...p, emergency_contacts: next }))
                  }}
                  placeholder="Relation"
                  className="rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2 text-xs text-[#06283D] dark:text-white"
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveMedicalId}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] font-bold px-6 py-3 text-sm min-h-[44px]"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Medical ID & Generate QR'}
          </button>
        </section>

        {/* QR Code Share Card */}
        <aside className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 backdrop-blur-xl p-6 ring-1 ring-teal-500/25 dark:ring-[#2DD4BF]/30 shadow-xl text-center space-y-4">
          <h2 className="font-display font-bold text-lg text-[#06283D] dark:text-white flex items-center justify-center gap-2">
            <QrCode className="w-5 h-5 text-[#0E7C7B] dark:text-[#2DD4BF]" />
            Paramedic QR Card
          </h2>
          {shareUrl ? (
            <>
              <div className="inline-block bg-white p-4 rounded-2xl shadow-md">
                <QRCodeSVG value={shareUrl} size={160} />
              </div>
              <p className="text-xs text-[#0B3954] dark:text-[#CCFBF1]/85">
                Hospital staff or paramedics can scan this code to view your blood group, allergies,
                and emergency contacts.
              </p>
              <div className="flex flex-col gap-2">
                <Link
                  to={`/medical-id/card/${form.share_token}`}
                  className="rounded-xl bg-[#06283D] dark:bg-[#051F30] text-white text-xs font-bold py-2.5 px-3"
                >
                  Preview Public Card
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(shareUrl)
                    pushToast('Medical ID link copied!', 'success')
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EBF9F7] dark:bg-[#0A3B57] text-[#06283D] dark:text-white text-xs font-semibold py-2.5 px-3"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy Share Link
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/80 py-8">
              Click <strong>Save Medical ID &amp; Generate QR</strong> to create your scannable
              emergency card.
            </p>
          )}
          <div className="rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] p-3 text-[11px] text-left text-[#0B3954] dark:text-[#CCFBF1] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0E7C7B] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
            <span>
              <strong>ABHA Ready:</strong> Optional 14-digit ABHA Health ID stored for future ABDM
              health-record exchange integration.
            </span>
          </div>
        </aside>
      </div>

      {/* Family Profiles Section */}
      <section className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 backdrop-blur-xl p-6 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-lg text-[#06283D] dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0E7C7B] dark:text-[#2DD4BF]" />
            Family Member Profiles ({family.length})
          </h2>
          <span className="text-xs text-[#0E7C7B] dark:text-[#5EEAD4] font-semibold">
            Book &amp; order for parents or children
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <input
            type="text"
            value={newMember.full_name}
            onChange={(e) => setNewMember((p) => ({ ...p, full_name: e.target.value }))}
            placeholder="Member full name"
            className="sm:col-span-2 rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2 text-xs text-[#06283D] dark:text-white"
          />
          <select
            value={newMember.relation}
            onChange={(e) => setNewMember((p) => ({ ...p, relation: e.target.value }))}
            className="rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2 text-xs text-[#06283D] dark:text-white"
          >
            <option>Parent</option>
            <option>Child</option>
            <option>Spouse</option>
            <option>Other</option>
          </select>
          <input
            type="number"
            value={newMember.age}
            onChange={(e) => setNewMember((p) => ({ ...p, age: e.target.value }))}
            placeholder="Age"
            className="rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2 text-xs text-[#06283D] dark:text-white"
          />
          <button
            type="button"
            onClick={handleAddFamily}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0E7C7B] dark:bg-[#14B8A6] text-white dark:text-[#042030] font-bold px-4 py-2 text-xs"
          >
            <UserPlus className="w-3.5 h-3.5" /> Add
          </button>
        </div>

        {family.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {family.map((m) => (
              <div
                key={m.id}
                className="rounded-xl bg-[#EBF9F7] dark:bg-[#051F30]/85 p-3.5 ring-1 ring-teal-500/20 dark:ring-teal-300/20 flex items-center justify-between gap-2"
              >
                <div>
                  <strong className="text-sm text-[#06283D] dark:text-white block">
                    {m.full_name}
                  </strong>
                  <span className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/80">
                    {m.relation} {m.age ? `· ${m.age} yrs` : ''} · {m.blood_group || 'N/A'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteFamily(m.id)}
                  aria-label={`Remove ${m.full_name}`}
                  className="p-1.5 text-[#D7263D] hover:bg-[#FFF0F2] rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
