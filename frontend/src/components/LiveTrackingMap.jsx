import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { MapPin, Navigation } from 'lucide-react'

/**
 * Interactive Leaflet + OpenStreetMap live tracking map for Ambulance Dispatch & Pharmacy Delivery.
 * Simulates real-time vehicle/rider progression along a route polyline with live ETA updates.
 */
export function LiveTrackingMap({
  mode = 'ambulance', // 'ambulance' | 'delivery'
  destinationLat = 12.9716,
  destinationLng = 77.5946,
  destinationLabel = 'Pickup / Delivery Point',
  initialEtaMinutes = 8,
  vehicleLabel = 'Ambulance Unit',
}) {
  const mapElRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const [progress, setProgress] = useState(0.15)

  const startLat = destinationLat + (mode === 'ambulance' ? 0.022 : -0.018)
  const startLng = destinationLng + (mode === 'ambulance' ? -0.024 : 0.021)

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return undefined

    const map = L.map(mapElRef.current, {
      center: [(startLat + destinationLat) / 2, (startLng + destinationLng) / 2],
      zoom: 13,
      zoomControl: true,
      attributionControl: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)

    const routeCoords = [
      [startLat, startLng],
      [(startLat + destinationLat) / 2 + 0.004, (startLng + destinationLng) / 2 - 0.003],
      [destinationLat, destinationLng],
    ]

    L.polyline(routeCoords, {
      color: mode === 'ambulance' ? '#D7263D' : '#0E7C7B',
      weight: 4,
      dashArray: '8 6',
      opacity: 0.85,
    }).addTo(map)

    const destIcon = L.divIcon({
      className: 'mp-dest-pin',
      html: `<div style="width:18px;height:18px;border-radius:9999px;background:#0B2545;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    })
    L.marker([destinationLat, destinationLng], { icon: destIcon })
      .addTo(map)
      .bindPopup(destinationLabel)

    const moverColor = mode === 'ambulance' ? '#D7263D' : '#0E7C7B'
    const moverEmoji = mode === 'ambulance' ? '🚑' : '🛵'
    const moverIcon = L.divIcon({
      className: 'mp-mover-pin',
      html: `<div style="width:34px;height:34px;border-radius:9999px;background:${moverColor};color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;border:3px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.35)">${moverEmoji}</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    })

    const mover = L.marker([startLat, startLng], { icon: moverIcon }).addTo(map)
    markerRef.current = mover
    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
  }, [destinationLat, destinationLng, destinationLabel, mode, startLat, startLng])

  // Animate moving marker smoothly toward destination
  useEffect(() => {
    const timer = setInterval(() => {
      setProgress((prev) => (prev >= 0.96 ? 0.12 : prev + 0.03))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!markerRef.current) return
    const lat = startLat + (destinationLat - startLat) * progress
    const lng = startLng + (destinationLng - startLng) * progress
    markerRef.current.setLatLng([lat, lng])
  }, [progress, startLat, startLng, destinationLat, destinationLng])

  const etaLeft = Math.max(1, Math.round(initialEtaMinutes * (1 - progress)))

  return (
    <div className="rounded-2xl overflow-hidden ring-1 ring-teal-500/25 dark:ring-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30]">
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-white/80 dark:bg-[#072C42]/90 border-b border-teal-500/20 dark:border-teal-300/20 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[#06283D] dark:text-white">
          <Navigation
            className={`w-4 h-4 ${mode === 'ambulance' ? 'text-[#D7263D]' : 'text-[#0E7C7B] dark:text-[#2DD4BF]'}`}
          />
          <span>
            {vehicleLabel} · Live GPS Simulation ({Math.round(progress * 100)}% en route)
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
            mode === 'ambulance'
              ? 'bg-[#D7263D]/20 text-[#D7263D] dark:text-[#FDA4AF]'
              : 'bg-teal-500/15 text-[#0E7C7B] dark:text-[#5EEAD4]'
          }`}
        >
          <MapPin className="w-3 h-3" />
          Live ETA: {etaLeft} min
        </span>
      </div>
      <div ref={mapElRef} className="w-full h-56 sm:h-64 z-10" />
    </div>
  )
}
