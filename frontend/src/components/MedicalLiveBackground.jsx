import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useTheme } from '../context/ThemeContext'

function getScene(pathname) {
  if (pathname.startsWith('/medicines')) return 'pharmacy'
  if (pathname.startsWith('/ambulance')) return 'emergency'
  if (pathname.startsWith('/login')) return 'login'
  return 'clinical'
}

const BACKGROUNDS = {
  login: {
    dark: 'linear-gradient(135deg, #061D2E 0%, #0A3852 45%, #123D4E 78%, #2A2510 100%)',
    light: 'linear-gradient(135deg, #E6F8F6 0%, #FFFBEB 48%, #E0F2FE 85%, #FEF3C7 100%)',
    orb1: '#F59E0B',
    orb2: '#14B8A6',
  },
  clinical: {
    dark: 'linear-gradient(135deg, #052236 0%, #0A4D68 42%, #088395 78%, #0E7C7B 100%)',
    light: 'linear-gradient(135deg, #D5F5F2 0%, #CCFBF1 45%, #D8F3FF 82%, #C7EFEA 100%)',
    orb1: '#05BFDB',
    orb2: '#2DD4BF',
  },
  pharmacy: {
    dark: 'linear-gradient(135deg, #032B29 0%, #0A4C4A 42%, #0F6E6A 76%, #0D9488 100%)',
    light: 'linear-gradient(135deg, #CCFBF1 0%, #D1FAE5 45%, #CFFAFE 82%, #A7F3D0 100%)',
    orb1: '#10B981',
    orb2: '#06B6D4',
  },
  emergency: {
    dark: 'linear-gradient(135deg, #1E0713 0%, #3A0A1E 38%, #0E233A 76%, #072F49 100%)',
    light: 'linear-gradient(135deg, #FFE4E6 0%, #FFF1F2 42%, #E0F2FE 85%, #FECDD3 100%)',
    orb1: '#D7263D',
    orb2: '#38BDF8',
  },
}

/**
 * Route-aware, theme-aware, and cursor-reactive live animated background:
 * - Moving the cursor anywhere animates flowing golden wave ribbons & golden shimmer particles.
 * - Clinical (Home/Book/Orders): ECG heartbeat waveforms & bio-molecular network.
 * - Login (/login): Enhanced golden interactive cursor waves + subtle medical crosses.
 * - Pharmacy (/medicines): Floating medicine symbols (Rx, capsules, bottles, tablets, crosses).
 * - Emergency (/ambulance): Animated rushing ambulance with siren beacon, headlights & speed lines.
 */
export function MedicalLiveBackground() {
  const { pathname } = useLocation()
  const { isDark, lowBandwidth } = useTheme()
  const canvasRef = useRef(null)
  const scene = getScene(pathname)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined
    if (lowBandwidth) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      return undefined
    }

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let animationId = 0
    let width = 0
    let height = 0
    let dpr = 1

    const pointer = {
      x: window.innerWidth * 0.5,
      y: window.innerHeight * 0.5,
      targetX: window.innerWidth * 0.5,
      targetY: window.innerHeight * 0.5,
      speed: 0,
      energy: 0.25,
    }

    const goldTrail = []
    const items = []
    const COUNT = scene === 'pharmacy' ? 26 : scene === 'emergency' ? 24 : 30

    const initItems = () => {
      items.length = 0
      for (let i = 0; i < COUNT; i++) {
        items.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.34,
          vy:
            scene === 'pharmacy'
              ? -(0.28 + Math.random() * 0.45)
              : (Math.random() - 0.5) * 0.28,
          size: scene === 'pharmacy' ? 14 + Math.random() * 14 : 4 + Math.random() * 6,
          angle: (Math.random() - 0.5) * 0.6,
          spin: (Math.random() - 0.5) * 0.008,
          kind: i % 5,
          alpha: isDark ? 0.22 + Math.random() * 0.2 : 0.2 + Math.random() * 0.16,
        })
      }
    }

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      initItems()
    }

    const handlePointerMove = (clientX, clientY) => {
      const dx = clientX - pointer.targetX
      const dy = clientY - pointer.targetY
      const dist = Math.hypot(dx, dy)
      pointer.targetX = clientX
      pointer.targetY = clientY
      pointer.speed = Math.min(45, pointer.speed + dist * 0.35)
      pointer.energy = Math.min(1, pointer.energy + 0.16)

      if (!mediaQuery.matches && dist > 3) {
        const count = Math.min(3, Math.max(1, Math.floor(dist / 14)))
        for (let i = 0; i < count; i++) {
          goldTrail.push({
            x: clientX + (Math.random() - 0.5) * 14,
            y: clientY + (Math.random() - 0.5) * 14,
            vx: (Math.random() - 0.5) * 0.8 + dx * 0.03,
            vy: -0.35 - Math.random() * 0.6 + dy * 0.02,
            r: 1.8 + Math.random() * 2.8,
            life: 1,
          })
        }
        if (goldTrail.length > 75) goldTrail.splice(0, goldTrail.length - 75)
      }
    }

    const onMouseMove = (e) => handlePointerMove(e.clientX, e.clientY)
    const onTouchMove = (e) => {
      if (e.touches?.[0]) handlePointerMove(e.touches[0].clientX, e.touches[0].clientY)
    }

    const ecgSample = (phase) => {
      if (phase < 0.12) return Math.sin((phase / 0.12) * Math.PI) * 0.14
      if (phase >= 0.18 && phase < 0.22) return -((phase - 0.18) / 0.04) * 0.16
      if (phase >= 0.22 && phase < 0.27) return -0.16 + ((phase - 0.22) / 0.05) * 1.16
      if (phase >= 0.27 && phase < 0.32) return 1.0 - ((phase - 0.27) / 0.05) * 1.28
      if (phase >= 0.32 && phase < 0.36) return -0.28 + ((phase - 0.32) / 0.04) * 0.28
      if (phase >= 0.44 && phase < 0.62) return Math.sin(((phase - 0.44) / 0.18) * Math.PI) * 0.24
      return 0
    }

    const drawGrid = (stroke) => {
      ctx.strokeStyle = stroke
      ctx.lineWidth = 1
      const grid = 48
      ctx.beginPath()
      for (let x = 0; x < width; x += grid) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, height)
      }
      for (let y = 0; y < height; y += grid) {
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
      }
      ctx.stroke()
    }

    // --- Cursor-reactive Golden Wave Ribbons ---
    const drawGoldenCursorWaves = (tick) => {
      pointer.x += (pointer.targetX - pointer.x) * 0.12
      pointer.y += (pointer.targetY - pointer.y) * 0.12
      pointer.speed *= 0.92
      pointer.energy = Math.max(0.22, pointer.energy * 0.985)

      const waveCount = scene === 'login' ? 4 : 3
      const baseAlpha = scene === 'login' ? 0.55 : 0.38

      // Soft golden cursor aura
      const auraRadius = 110 + pointer.speed * 2.5
      const aura = ctx.createRadialGradient(
        pointer.x,
        pointer.y,
        0,
        pointer.x,
        pointer.y,
        auraRadius
      )
      aura.addColorStop(
        0,
        isDark
          ? `rgba(253, 224, 71, ${0.18 * pointer.energy})`
          : `rgba(245, 158, 11, ${0.18 * pointer.energy})`
      )
      aura.addColorStop(1, 'rgba(251, 191, 36, 0)')
      ctx.fillStyle = aura
      ctx.beginPath()
      ctx.arc(pointer.x, pointer.y, auraRadius, 0, Math.PI * 2)
      ctx.fill()

      for (let w = 0; w < waveCount; w++) {
        const ribbonY =
          scene === 'login'
            ? height * (0.28 + w * 0.16)
            : height * (0.42 + w * 0.14)
        const amp = 14 + pointer.speed * 0.85 + w * 5
        const freq = 0.0065 + w * 0.0018
        const phase = tick * (0.028 + w * 0.008) + pointer.x * 0.006

        const grad = ctx.createLinearGradient(0, 0, width, 0)
        if (isDark) {
          grad.addColorStop(0, `rgba(217, 119, 6, ${baseAlpha * 0.45})`)
          grad.addColorStop(0.5, `rgba(253, 224, 71, ${baseAlpha * pointer.energy + 0.15})`)
          grad.addColorStop(1, `rgba(245, 158, 11, ${baseAlpha * 0.45})`)
        } else {
          grad.addColorStop(0, `rgba(217, 119, 6, ${baseAlpha * 0.5})`)
          grad.addColorStop(0.5, `rgba(245, 158, 11, ${baseAlpha * pointer.energy + 0.2})`)
          grad.addColorStop(1, `rgba(180, 83, 9, ${baseAlpha * 0.5})`)
        }

        ctx.beginPath()
        for (let x = 0; x <= width; x += 6) {
          const dx = x - pointer.x
          const influence = Math.exp(-(dx * dx) / 26000)
          const pullY = (pointer.y - ribbonY) * 0.34 * influence * pointer.energy
          const ripple =
            Math.sin(dx * 0.032 - tick * 0.12) * (10 + pointer.speed * 0.9) * influence
          const y = ribbonY + Math.sin(x * freq + phase) * amp + pullY + ripple
          if (x === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = grad
        ctx.lineWidth = w === 0 ? 2.4 : 1.7
        ctx.stroke()
      }

      // Golden shimmer trail particles
      for (let i = goldTrail.length - 1; i >= 0; i--) {
        const pt = goldTrail[i]
        pt.x += pt.vx
        pt.y += pt.vy
        pt.life -= 0.022
        if (pt.life <= 0) {
          goldTrail.splice(i, 1)
          continue
        }
        ctx.fillStyle = isDark
          ? `rgba(253, 224, 71, ${pt.life * 0.75})`
          : `rgba(217, 119, 6, ${pt.life * 0.65})`
        ctx.beginPath()
        ctx.arc(pt.x, pt.y, pt.r * pt.life, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const drawEcgTrack = (baseY, amplitude, wavelength, speedOffset, strokeStyle, glowColor, dotColor) => {
      ctx.beginPath()
      for (let x = 0; x <= width; x += 4) {
        const cyclePos = (((x + speedOffset) % wavelength) + wavelength) % wavelength
        const y = baseY - ecgSample(cyclePos / wavelength) * amplitude
        if (x === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.strokeStyle = strokeStyle
      ctx.lineWidth = 2
      ctx.stroke()

      const pulseX = ((Math.abs(speedOffset) * 1.35) % (width + 160)) - 80
      if (pulseX >= 0 && pulseX <= width) {
        const cyclePos = (((pulseX + speedOffset) % wavelength) + wavelength) % wavelength
        const pulseY = baseY - ecgSample(cyclePos / wavelength) * amplitude
        const grad = ctx.createRadialGradient(pulseX, pulseY, 0, pulseX, pulseY, 22)
        grad.addColorStop(0, glowColor)
        grad.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(pulseX, pulseY, 22, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = dotColor
        ctx.beginPath()
        ctx.arc(pulseX, pulseY, 3, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const drawRxSymbol = (x, y, size, angle, alpha) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle * 0.5)
      ctx.fillStyle = isDark
        ? `rgba(94, 234, 212, ${alpha * 1.15})`
        : `rgba(13, 148, 136, ${alpha * 1.15})`
      ctx.strokeStyle = isDark
        ? `rgba(45, 212, 191, ${alpha * 0.7})`
        : `rgba(14, 124, 123, ${alpha * 0.6})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(0, 0, size * 0.95, 0, Math.PI * 2)
      ctx.stroke()
      ctx.font = `900 ${Math.round(size * 0.95)}px Archivo, Inter, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('℞', 0, 1)
      ctx.restore()
    }

    const drawCapsuleSymbol = (x, y, size, angle, alpha) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      const w = size * 1.75
      const h = size * 0.78
      const r = h / 2

      ctx.fillStyle = isDark
        ? `rgba(45, 212, 191, ${alpha * 1.2})`
        : `rgba(13, 148, 136, ${alpha * 1.1})`
      ctx.beginPath()
      ctx.roundRect(-w / 2, -h / 2, w / 2 + 1, h, [r, 0, 0, r])
      ctx.fill()

      ctx.fillStyle = isDark
        ? `rgba(56, 189, 248, ${alpha * 1.15})`
        : `rgba(8, 145, 178, ${alpha})`
      ctx.beginPath()
      ctx.roundRect(0, -h / 2, w / 2, h, [0, r, r, 0])
      ctx.fill()

      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.9})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(-w * 0.3, -h * 0.22)
      ctx.lineTo(w * 0.25, -h * 0.22)
      ctx.stroke()
      ctx.restore()
    }

    const drawMedicineBottle = (x, y, size, angle, alpha) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle * 0.45)
      const bw = size * 0.95
      const bh = size * 1.25
      const stroke = isDark
        ? `rgba(94, 234, 212, ${alpha * 1.2})`
        : `rgba(14, 124, 123, ${alpha * 1.1})`
      const fill = isDark
        ? `rgba(20, 184, 166, ${alpha * 0.45})`
        : `rgba(20, 184, 166, ${alpha * 0.3})`

      ctx.fillStyle = stroke
      ctx.beginPath()
      ctx.roundRect(-bw * 0.34, -bh * 0.58, bw * 0.68, bh * 0.16, 3)
      ctx.fill()

      ctx.fillStyle = fill
      ctx.strokeStyle = stroke
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.roundRect(-bw * 0.5, -bh * 0.38, bw, bh * 0.88, 6)
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = stroke
      const cArm = size * 0.38
      const cThick = Math.max(2, size * 0.12)
      ctx.fillRect(-cArm / 2, bh * 0.06 - cThick / 2, cArm, cThick)
      ctx.fillRect(-cThick / 2, bh * 0.06 - cArm / 2, cThick, cArm)
      ctx.restore()
    }

    const drawTabletSymbol = (x, y, size, angle, alpha) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      const r = size * 0.68
      ctx.fillStyle = isDark
        ? `rgba(110, 231, 183, ${alpha * 0.45})`
        : `rgba(16, 185, 129, ${alpha * 0.32})`
      ctx.strokeStyle = isDark
        ? `rgba(110, 231, 183, ${alpha * 1.2})`
        : `rgba(13, 148, 136, ${alpha * 1.1})`
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()

      ctx.beginPath()
      ctx.moveTo(-r * 0.65, 0)
      ctx.lineTo(r * 0.65, 0)
      ctx.stroke()
      ctx.restore()
    }

    const drawMedicalCross = (x, y, size, alpha) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.fillStyle = isDark
        ? `rgba(94, 234, 212, ${alpha})`
        : `rgba(14, 124, 123, ${alpha})`
      const arm = size * 1.1
      const thick = Math.max(2, size * 0.32)
      ctx.beginPath()
      ctx.roundRect(-arm / 2, -thick / 2, arm, thick, 3)
      ctx.roundRect(-thick / 2, -arm / 2, thick, arm, 3)
      ctx.fill()
      ctx.restore()
    }

    // --- Animated Jumping Man Holding "MEDICINE" Poster for /medicines ---
    const drawJumpingMedicineMan = (x, groundY, scale, tick) => {
      const cycle = mediaQuery.matches ? 0 : Math.abs(Math.sin(tick * 0.065))
      const jumpHeight = Math.pow(cycle, 0.85) * 44
      const tilt = mediaQuery.matches ? 0 : Math.sin(tick * 0.065) * 0.06
      const legKick = mediaQuery.matches ? 0 : cycle * 0.45

      ctx.save()

      // Soft ground shadow shrinking as he jumps higher
      ctx.fillStyle = isDark ? 'rgba(2, 16, 24, 0.45)' : 'rgba(6, 40, 61, 0.18)'
      ctx.beginPath()
      ctx.ellipse(
        x,
        groundY + 6 * scale,
        (36 - jumpHeight * 0.32) * scale,
        (7 - jumpHeight * 0.06) * scale,
        0,
        0,
        Math.PI * 2
      )
      ctx.fill()

      ctx.translate(x, groundY - jumpHeight * scale)
      ctx.scale(scale, scale)
      ctx.rotate(tilt)

      // Legs (bent outward cheerfully while jumping)
      ctx.strokeStyle = isDark ? '#0F172A' : '#0B2545'
      ctx.lineWidth = 8
      ctx.lineCap = 'round'
      // Left leg
      ctx.beginPath()
      ctx.moveTo(-8, -28)
      ctx.lineTo(-14 - legKick * 16, -12 - legKick * 6)
      ctx.lineTo(-10 - legKick * 12, 0)
      ctx.stroke()
      // Right leg
      ctx.beginPath()
      ctx.moveTo(8, -28)
      ctx.lineTo(14 + legKick * 16, -12 - legKick * 6)
      ctx.lineTo(10 + legKick * 12, 0)
      ctx.stroke()

      // Shoes
      ctx.fillStyle = '#F59E0B'
      ctx.beginPath()
      ctx.ellipse(-10 - legKick * 12, 2, 7, 4, 0, 0, Math.PI * 2)
      ctx.ellipse(10 + legKick * 12, 2, 7, 4, 0, 0, Math.PI * 2)
      ctx.fill()

      // Torso (vibrant medical scrub / jacket)
      ctx.fillStyle = isDark ? '#14B8A6' : '#0E7C7B'
      ctx.beginPath()
      ctx.roundRect(-15, -66, 30, 40, 10)
      ctx.fill()

      // White coat lapel / pocket accent
      ctx.fillStyle = '#F0FDFA'
      ctx.fillRect(-3, -64, 6, 34)

      // Head
      ctx.fillStyle = '#FDBA74'
      ctx.beginPath()
      ctx.arc(0, -80, 13, 0, Math.PI * 2)
      ctx.fill()

      // Hair
      ctx.fillStyle = '#0B2545'
      ctx.beginPath()
      ctx.arc(0, -83, 13, Math.PI, Math.PI * 2)
      ctx.fill()

      // Happy eyes & smile
      ctx.fillStyle = '#0B2545'
      ctx.beginPath()
      ctx.arc(-4.5, -80, 1.6, 0, Math.PI * 2)
      ctx.arc(4.5, -80, 1.6, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#0B2545'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(0, -77, 4.5, 0.15 * Math.PI, 0.85 * Math.PI)
      ctx.stroke()

      // Arms raised high holding the poster
      ctx.strokeStyle = '#FDBA74'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.moveTo(-13, -58)
      ctx.lineTo(-34, -84)
      ctx.lineTo(-42, -104)
      ctx.moveTo(13, -58)
      ctx.lineTo(34, -84)
      ctx.lineTo(42, -104)
      ctx.stroke()

      // Poster board held overhead written "MEDICINE"
      const pw = 136
      const ph = 46
      const py = -148

      // Poster glow
      ctx.shadowColor = isDark ? 'rgba(251, 191, 36, 0.45)' : 'rgba(14, 124, 123, 0.25)'
      ctx.shadowBlur = 14
      ctx.fillStyle = '#FFFBEB'
      ctx.strokeStyle = '#F59E0B'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.roundRect(-pw / 2, py, pw, ph, 10)
      ctx.fill()
      ctx.stroke()
      ctx.shadowBlur = 0

      // Small medical cross badge on poster left
      ctx.fillStyle = '#D7263D'
      ctx.fillRect(-pw / 2 + 12, py + ph / 2 - 2.5, 13, 5)
      ctx.fillRect(-pw / 2 + 16, py + ph / 2 - 6.5, 5, 13)

      // "MEDICINE" bold text on poster
      ctx.fillStyle = '#06283D'
      ctx.font = '900 17px Archivo, Inter, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('MEDICINE', 8, py + ph / 2 + 1)

      // Hands gripping poster bottom corners
      ctx.fillStyle = '#FDBA74'
      ctx.beginPath()
      ctx.arc(-42, -104, 4.5, 0, Math.PI * 2)
      ctx.arc(42, -104, 4.5, 0, Math.PI * 2)
      ctx.fill()

      ctx.restore()
    }

    // --- Animated Flying Airplane Towing Large Elderly-Readable "BUY THE CHEAPEST MEDICINE" Poster ---
    const drawMedicinePlaneBanner = (targetCtx, x, y, scale, tiltAngle, tick) => {
      targetCtx.save()
      targetCtx.globalAlpha = 0.94
      targetCtx.translate(x, y)
      targetCtx.rotate(tiltAngle)
      targetCtx.scale(scale, scale)

      const flutter = mediaQuery.matches ? 0 : Math.sin(tick * 0.14) * 4.5

      // Tow cables from plane tail to banner leading pole
      targetCtx.strokeStyle = isDark ? '#FDE047' : '#0B2545'
      targetCtx.lineWidth = 2.2
      targetCtx.beginPath()
      targetCtx.moveTo(-48, 0)
      targetCtx.lineTo(-86, -22 + flutter * 0.4)
      targetCtx.moveTo(-48, 0)
      targetCtx.lineTo(-86, 24 + flutter * 0.4)
      targetCtx.stroke()

      // Leading vertical pole of banner
      targetCtx.strokeStyle = '#D97706'
      targetCtx.lineWidth = 4
      targetCtx.beginPath()
      targetCtx.moveTo(-86, -26 + flutter * 0.4)
      targetCtx.lineTo(-86, 28 + flutter * 0.4)
      targetCtx.stroke()

      // Large, high-contrast fluttering banner cloth for elderly readability
      const bLeft = -436
      const bRight = -86
      const bTop = -28
      const bBot = 30

      targetCtx.save()
      targetCtx.shadowColor = isDark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(6, 40, 61, 0.28)'
      targetCtx.shadowBlur = 18
      targetCtx.fillStyle = '#FFFDF2'
      targetCtx.strokeStyle = '#D97706'
      targetCtx.lineWidth = 3.2

      targetCtx.beginPath()
      targetCtx.moveTo(bRight, bTop + flutter * 0.4)
      for (let bx = bRight; bx >= bLeft; bx -= 20) {
        const wave = mediaQuery.matches ? 0 : Math.sin((bRight - bx) * 0.032 - tick * 0.14) * 4
        targetCtx.lineTo(bx, bTop + wave)
      }
      const tailWave = mediaQuery.matches ? 0 : Math.sin((bRight - bLeft) * 0.032 - tick * 0.14) * 4
      targetCtx.lineTo(bLeft + 18, (bTop + bBot) / 2 + tailWave)
      for (let bx = bLeft; bx <= bRight; bx += 20) {
        const wave = mediaQuery.matches ? 0 : Math.sin((bRight - bx) * 0.032 - tick * 0.14) * 4
        targetCtx.lineTo(bx, bBot + wave)
      }
      targetCtx.closePath()
      targetCtx.fill()
      targetCtx.stroke()
      targetCtx.shadowBlur = 0

      // Bold medical cross badge inside banner left side
      targetCtx.fillStyle = '#D7263D'
      targetCtx.fillRect(bLeft + 28, -2.5 + tailWave * 0.7, 16, 6)
      targetCtx.fillRect(bLeft + 33, -7.5 + tailWave * 0.7, 6, 16)

      // Large, bold high-contrast text for elderly readability
      targetCtx.fillStyle = '#041E30'
      targetCtx.font = '900 18px Archivo, Inter, sans-serif'
      targetCtx.textAlign = 'center'
      targetCtx.textBaseline = 'middle'
      targetCtx.fillText('BUY THE CHEAPEST MEDICINE', (bLeft + bRight) / 2 + 12, 2 + flutter * 0.3)
      targetCtx.restore()

      // Airplane fuselage (scaled & crisp)
      targetCtx.fillStyle = '#FFFFFF'
      targetCtx.strokeStyle = '#0E7C7B'
      targetCtx.lineWidth = 2.5
      targetCtx.beginPath()
      targetCtx.moveTo(-48, 0)
      targetCtx.quadraticCurveTo(-24, -17, 22, -14)
      targetCtx.quadraticCurveTo(50, -11, 58, 0)
      targetCtx.quadraticCurveTo(50, 14, 16, 14)
      targetCtx.lineTo(-38, 10)
      targetCtx.closePath()
      targetCtx.fill()
      targetCtx.stroke()

      // Tail fin
      targetCtx.fillStyle = '#0E7C7B'
      targetCtx.beginPath()
      targetCtx.moveTo(-45, -1)
      targetCtx.lineTo(-55, -24)
      targetCtx.lineTo(-34, -22)
      targetCtx.lineTo(-27, -5)
      targetCtx.closePath()
      targetCtx.fill()

      // Cockpit window
      targetCtx.fillStyle = '#0891B2'
      targetCtx.beginPath()
      targetCtx.moveTo(10, -13)
      targetCtx.quadraticCurveTo(28, -14, 36, -3)
      targetCtx.lineTo(10, -3)
      targetCtx.closePath()
      targetCtx.fill()

      // Teal fuselage stripe
      targetCtx.fillStyle = '#14B8A6'
      targetCtx.fillRect(-34, 2, 76, 5)

      // Wing
      targetCtx.fillStyle = '#F59E0B'
      targetCtx.beginPath()
      targetCtx.roundRect(-10, 5, 28, 8, 4)
      targetCtx.fill()

      // Spinning propeller blur at nose
      const propH = mediaQuery.matches ? 19 : 7 + Math.abs(Math.sin(tick * 0.85)) * 19
      targetCtx.strokeStyle = isDark ? 'rgba(253, 224, 71, 0.95)' : 'rgba(11, 37, 69, 0.8)'
      targetCtx.lineWidth = 3.5
      targetCtx.lineCap = 'round'
      targetCtx.beginPath()
      targetCtx.moveTo(60, -propH)
      targetCtx.lineTo(60, propH)
      targetCtx.stroke()

      targetCtx.fillStyle = '#D7263D'
      targetCtx.beginPath()
      targetCtx.arc(58, 0, 4.2, 0, Math.PI * 2)
      targetCtx.fill()

      targetCtx.restore()
    }

    const drawAmbulanceVehicle = (x, y, scale, tick) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)

      const bounce = Math.sin(tick * 0.24) * 1.2
      ctx.translate(0, bounce)

      const beamGrad = ctx.createLinearGradient(96, 8, 290, 24)
      beamGrad.addColorStop(0, isDark ? 'rgba(254, 240, 138, 0.42)' : 'rgba(250, 204, 21, 0.32)')
      beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)')
      ctx.fillStyle = beamGrad
      ctx.beginPath()
      ctx.moveTo(95, 4)
      ctx.lineTo(295, -24)
      ctx.lineTo(295, 46)
      ctx.lineTo(95, 18)
      ctx.closePath()
      ctx.fill()

      const redActive = Math.sin(tick * 0.22) > 0
      const beaconX = 24
      const beaconY = -44
      const sirenGrad = ctx.createRadialGradient(beaconX, beaconY, 2, beaconX, beaconY, 68)
      if (redActive) {
        sirenGrad.addColorStop(0, 'rgba(215, 38, 61, 0.72)')
        sirenGrad.addColorStop(1, 'rgba(215, 38, 61, 0)')
      } else {
        sirenGrad.addColorStop(0, 'rgba(56, 189, 248, 0.72)')
        sirenGrad.addColorStop(1, 'rgba(56, 189, 248, 0)')
      }
      ctx.fillStyle = sirenGrad
      ctx.beginPath()
      ctx.arc(beaconX, beaconY, 68, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = redActive ? '#FB7185' : '#38BDF8'
      ctx.beginPath()
      ctx.roundRect(10, -47, 28, 8, 4)
      ctx.fill()

      ctx.fillStyle = isDark ? 'rgba(240, 253, 250, 0.9)' : 'rgba(255, 255, 255, 0.94)'
      ctx.strokeStyle = isDark ? 'rgba(153, 246, 228, 0.7)' : 'rgba(11, 37, 69, 0.35)'
      ctx.lineWidth = 2

      ctx.beginPath()
      ctx.roundRect(-92, -38, 128, 64, [10, 6, 4, 8])
      ctx.fill()
      ctx.stroke()

      ctx.beginPath()
      ctx.moveTo(36, -30)
      ctx.lineTo(68, -28)
      ctx.lineTo(94, -4)
      ctx.lineTo(96, 26)
      ctx.lineTo(36, 26)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = isDark ? 'rgba(10, 77, 104, 0.85)' : 'rgba(14, 116, 144, 0.75)'
      ctx.beginPath()
      ctx.moveTo(44, -22)
      ctx.lineTo(65, -21)
      ctx.lineTo(84, -4)
      ctx.lineTo(44, -4)
      ctx.closePath()
      ctx.fill()

      ctx.fillStyle = '#D7263D'
      ctx.fillRect(-91, 4, 186, 8)
      ctx.fillRect(-44, -22, 22, 7)
      ctx.fillRect(-36.5, -29.5, 7, 22)

      const drawWheel = (wx, wy) => {
        ctx.save()
        ctx.translate(wx, wy)
        ctx.fillStyle = '#0B2545'
        ctx.beginPath()
        ctx.arc(0, 0, 16, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = '#CCFBF1'
        ctx.beginPath()
        ctx.arc(0, 0, 8, 0, Math.PI * 2)
        ctx.fill()

        ctx.rotate(tick * 0.28)
        ctx.strokeStyle = '#0B2545'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(-6, 0)
        ctx.lineTo(6, 0)
        ctx.moveTo(0, -6)
        ctx.lineTo(0, 6)
        ctx.stroke()
        ctx.restore()
      }

      drawWheel(-52, 27)
      drawWheel(60, 27)

      ctx.fillStyle = '#FEF08A'
      ctx.beginPath()
      ctx.arc(93, 10, 4.5, 0, Math.PI * 2)
      ctx.fill()

      ctx.restore()
    }

    let t = 0
    const render = () => {
      ctx.clearRect(0, 0, width, height)

      drawGrid(
        scene === 'emergency'
          ? isDark
            ? 'rgba(251, 113, 133, 0.045)'
            : 'rgba(215, 38, 61, 0.04)'
          : isDark
          ? 'rgba(153, 246, 228, 0.045)'
          : 'rgba(14, 124, 123, 0.055)'
      )

      if (scene === 'clinical' || scene === 'login') {
        drawEcgTrack(
          height * 0.24,
          44,
          290,
          t * 0.95,
          isDark ? 'rgba(45, 212, 191, 0.28)' : 'rgba(14, 124, 123, 0.2)',
          isDark ? 'rgba(45, 212, 191, 0.6)' : 'rgba(14, 124, 123, 0.4)',
          isDark ? '#99F6E4' : '#0E7C7B'
        )

        for (let i = 0; i < items.length; i++) {
          const p = items[i]
          if (!mediaQuery.matches) {
            p.x = ((p.x + p.vx + width + 40) % (width + 40)) - 20
            p.y = ((p.y + p.vy + height + 40) % (height + 40)) - 20
          }
          for (let j = i + 1; j < items.length; j++) {
            const q = items[j]
            const dist = Math.hypot(p.x - q.x, p.y - q.y)
            if (dist < 145) {
              ctx.strokeStyle = isDark
                ? `rgba(94, 234, 212, ${(1 - dist / 145) * 0.14})`
                : `rgba(14, 124, 123, ${(1 - dist / 145) * 0.12})`
              ctx.lineWidth = 1
              ctx.beginPath()
              ctx.moveTo(p.x, p.y)
              ctx.lineTo(q.x, q.y)
              ctx.stroke()
            }
          }
          if (p.kind % 2 === 0) drawMedicalCross(p.x, p.y, p.size * 1.4, p.alpha)
          else {
            ctx.fillStyle = isDark
              ? `rgba(251, 191, 36, ${p.alpha * 0.9})`
              : `rgba(217, 119, 6, ${p.alpha * 0.8})`
            ctx.beginPath()
            ctx.arc(p.x, p.y, p.size * 0.45, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      } else if (scene === 'pharmacy') {
        ctx.beginPath()
        for (let x = 0; x <= width; x += 6) {
          const y = height * 0.52 + Math.sin(x * 0.008 + t * 0.025) * 26
          if (x === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = isDark ? 'rgba(52, 211, 153, 0.2)' : 'rgba(13, 148, 136, 0.16)'
        ctx.lineWidth = 2
        ctx.stroke()

        for (let i = 0; i < items.length; i++) {
          const p = items[i]
          if (!mediaQuery.matches) {
            p.x += Math.sin(t * 0.014 + i) * 0.3 + p.vx * 0.35
            p.y += p.vy
            p.angle += p.spin
            if (p.y < -45) {
              p.y = height + 45
              p.x = Math.random() * width
            }
          }
          if (p.kind === 0) drawRxSymbol(p.x, p.y, p.size, p.angle, p.alpha)
          else if (p.kind === 1) drawCapsuleSymbol(p.x, p.y, p.size, p.angle, p.alpha)
          else if (p.kind === 2) drawMedicineBottle(p.x, p.y, p.size, p.angle, p.alpha)
          else if (p.kind === 3) drawTabletSymbol(p.x, p.y, p.size, p.angle, p.alpha)
          else drawMedicalCross(p.x, p.y, p.size * 0.95, p.alpha)
        }

        // Large elderly-readable airplane flying all over the entire page
        const planeScale = width < 640 ? 0.82 : 1.18
        const planeSpeed = 2.0
        const planeSpan = width + 680
        const planeX = mediaQuery.matches ? width * 0.72 : ((t * planeSpeed) % planeSpan) - 120
        const yAmplitude = height * 0.27
        const yCenter = height * 0.48
        const planeY =
          yCenter + (mediaQuery.matches ? -height * 0.2 : Math.sin(t * 0.011) * yAmplitude)
        const dy = mediaQuery.matches ? 0 : Math.cos(t * 0.011) * yAmplitude * 0.011
        const tiltAngle = Math.atan2(dy, planeSpeed) * 0.85
        drawMedicinePlaneBanner(ctx, planeX, planeY, planeScale, tiltAngle, t)

        // Animated man jumping and holding a "MEDICINE" poster
        const manScale = width < 640 ? 0.72 : 0.95
        const manX =
          width >= 1380
            ? Math.max(82, (width - 1152) * 0.25)
            : width < 640
            ? width * 0.78
            : width * 0.83
        const manGroundY = height * 0.88
        drawJumpingMedicineMan(manX, manGroundY, manScale, t)
      } else {
        const roadY = height * 0.84
        const cx = width * 0.5
        const cy = height * 0.42
        const maxR = Math.max(width, height) * 0.5
        for (let rIdx = 0; rIdx < 3; rIdx++) {
          const prog = (t * 0.004 + rIdx * 0.33) % 1
          const radius = 32 + prog * maxR
          const alpha = (1 - prog) * (isDark ? 0.24 : 0.18)
          ctx.strokeStyle =
            rIdx % 2 === 0
              ? `rgba(215, 38, 61, ${alpha})`
              : `rgba(56, 189, 248, ${alpha})`
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(cx, cy, radius, 0, Math.PI * 2)
          ctx.stroke()
        }

        drawEcgTrack(
          height * 0.22,
          44,
          230,
          t * 1.7,
          isDark ? 'rgba(251, 113, 133, 0.36)' : 'rgba(215, 38, 61, 0.25)',
          'rgba(215, 38, 61, 0.65)',
          '#FDA4AF'
        )

        ctx.fillStyle = isDark ? 'rgba(5, 18, 30, 0.55)' : 'rgba(11, 37, 69, 0.12)'
        ctx.fillRect(0, roadY - 12, width, height - roadY + 12)

        ctx.strokeStyle = isDark ? 'rgba(153, 246, 228, 0.35)' : 'rgba(11, 37, 69, 0.3)'
        ctx.lineWidth = 3
        ctx.setLineDash([34, 28])
        ctx.lineDashOffset = t * 6.5
        ctx.beginPath()
        ctx.moveTo(0, roadY + 26)
        ctx.lineTo(width, roadY + 26)
        ctx.stroke()
        ctx.setLineDash([])

        for (let i = 0; i < 14; i++) {
          const sx = ((i * 140 - t * 8) % (width + 180) + width + 180) % (width + 180) - 90
          const sy = roadY - 58 + (i % 5) * 18
          ctx.strokeStyle =
            i % 2 === 0
              ? isDark
                ? 'rgba(251, 113, 133, 0.32)'
                : 'rgba(215, 38, 61, 0.24)'
              : isDark
              ? 'rgba(56, 189, 248, 0.28)'
              : 'rgba(8, 145, 178, 0.22)'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(sx, sy)
          ctx.lineTo(sx + 48, sy)
          ctx.stroke()
        }

        const ambSpan = width + 420
        const ambX = mediaQuery.matches ? width * 0.5 : ((t * 4.2) % ambSpan) - 210
        const ambScale = width < 640 ? 0.78 : 1.05
        drawAmbulanceVehicle(ambX, roadY - 16 * ambScale, ambScale, t)
      }

      // Golden cursor-reactive wave across the web app
      drawGoldenCursorWaves(t)

      if (!mediaQuery.matches) {
        t += 1
        animationId = window.requestAnimationFrame(render)
      }
    }

    resize()
    render()

    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    return () => {
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('touchmove', onTouchMove)
      window.cancelAnimationFrame(animationId)
    }
  }, [scene, isDark, lowBandwidth])

  const palette = BACKGROUNDS[scene]

  return (
    <div
      aria-hidden="true"
      data-scene={scene}
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-all duration-700"
      style={{ background: isDark ? palette.dark : palette.light }}
    >
      <div
        className="absolute -top-32 -left-24 w-[540px] h-[540px] rounded-full blur-3xl transition-all duration-700"
        style={{
          opacity: isDark ? 0.45 : 0.35,
          background: `radial-gradient(circle, ${palette.orb1} 0%, transparent 70%)`,
        }}
      />
      <div
        className="absolute bottom-0 right-0 w-[560px] h-[560px] rounded-full blur-3xl transition-all duration-700"
        style={{
          opacity: isDark ? 0.4 : 0.3,
          background: `radial-gradient(circle, ${palette.orb2} 0%, transparent 70%)`,
        }}
      />
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  )
}
