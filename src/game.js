/**
 * Spheres of Chaos-style Asteroids with Nostr integration
 * Psychedelic visuals, particles, and chaos!
 */

import * as nostr from './nostr.js'

// Audio context and sounds
let audioCtx = null
let masterGain = null

function initAudio() {
  if (audioCtx) return
  audioCtx = new (window.AudioContext || window.webkitAudioContext)()
  masterGain = audioCtx.createGain()
  masterGain.gain.value = 0.3
  masterGain.connect(audioCtx.destination)
}

function playTone(freq, duration, type = 'square', attack = 0.01, decay = 0.1) {
  if (!audioCtx) return
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime)
  gain.gain.setValueAtTime(0, audioCtx.currentTime)
  gain.gain.linearRampToValueAtTime(0.3, audioCtx.currentTime + attack)
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration)
  osc.connect(gain)
  gain.connect(masterGain)
  osc.start()
  osc.stop(audioCtx.currentTime + duration)
}

function playShoot() {
  if (!audioCtx) return
  // Quick laser zap
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  osc.type = 'square'
  osc.frequency.setValueAtTime(880, audioCtx.currentTime)
  osc.frequency.exponentialRampToValueAtTime(110, audioCtx.currentTime + 0.1)
  gain.gain.setValueAtTime(0.15, audioCtx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.1)
  osc.connect(gain)
  gain.connect(masterGain)
  osc.start()
  osc.stop(audioCtx.currentTime + 0.1)
}

function playExplosion(size) {
  if (!audioCtx) return
  // Noise burst for explosion
  const bufferSize = audioCtx.sampleRate * 0.3
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2)
  }
  const noise = audioCtx.createBufferSource()
  noise.buffer = buffer

  const filter = audioCtx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(1000 + size * 500, audioCtx.currentTime)
  filter.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.3)

  const gain = audioCtx.createGain()
  gain.gain.setValueAtTime(0.3 * size / 3, audioCtx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3)

  noise.connect(filter)
  filter.connect(gain)
  gain.connect(masterGain)
  noise.start()
}

function playPowerup() {
  if (!audioCtx) return
  // Ascending arpeggio chime
  const notes = [523, 659, 784, 1047] // C5, E5, G5, C6
  notes.forEach((freq, i) => {
    setTimeout(() => playTone(freq, 0.15, 'sine', 0.01, 0.1), i * 50)
  })
}

function playThrust() {
  if (!audioCtx || thrustSound) return
  // Continuous low rumble
  thrustSound = audioCtx.createOscillator()
  thrustGain = audioCtx.createGain()
  thrustSound.type = 'sawtooth'
  thrustSound.frequency.setValueAtTime(55, audioCtx.currentTime)
  thrustGain.gain.setValueAtTime(0, audioCtx.currentTime)
  thrustGain.gain.linearRampToValueAtTime(0.08, audioCtx.currentTime + 0.1)

  const filter = audioCtx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 200

  thrustSound.connect(filter)
  filter.connect(thrustGain)
  thrustGain.connect(masterGain)
  thrustSound.start()
}

function stopThrust() {
  if (thrustSound) {
    thrustGain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.1)
    setTimeout(() => {
      try { thrustSound.stop() } catch(e) {}
      thrustSound = null
      thrustGain = null
    }, 150)
  }
}

function playDeath() {
  if (!audioCtx) return
  // Descending doom tone
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(440, audioCtx.currentTime)
  osc.frequency.exponentialRampToValueAtTime(55, audioCtx.currentTime + 0.8)
  gain.gain.setValueAtTime(0.25, audioCtx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.8)
  osc.connect(gain)
  gain.connect(masterGain)
  osc.start()
  osc.stop(audioCtx.currentTime + 0.8)

  // Add some noise
  playExplosion(3)
}

function playChime(note = 0) {
  if (!audioCtx) return
  // Melodic chime like Spheres of Chaos
  const baseFreq = 220 * Math.pow(2, note / 12)
  playTone(baseFreq, 0.3, 'sine', 0.01, 0.2)
  playTone(baseFreq * 2, 0.2, 'sine', 0.02, 0.15)
}

let thrustSound = null
let thrustGain = null
let lastChime = 0

// Canvas and context
let canvas, ctx
let width, height

// Game state
let ship, asteroids, bullets, particles, powerups, stars
let score = 0
let lives = 3
let level = 1
let best = parseInt(localStorage.getItem('asteroids-best')) || 0
let gameOver = false
let gameRunning = false
let screenShake = 0
let globalHue = 0

// Power-up state
let rapidFire = 0
let spreadShot = 0
let shield = 0

// Controls
const keys = {}

// UI elements
let scoreEl, bestEl, livesEl
let gameMessage, messageText
let loginBtn, loginModal

// Constants
const SHIP_SIZE = 15
const SHIP_THRUST = 0.12
const SHIP_FRICTION = 0.99
const SHIP_ROTATION = 0.08
const BULLET_SPEED = 10
const BULLET_LIFETIME = 50
const ASTEROID_SPEED = 1.5
const INVINCIBILITY_TIME = 120
const MAX_PARTICLES = 2000
const TRAIL_LENGTH = 8

// Initialize game
function init() {
  canvas = document.getElementById('game-canvas')
  ctx = canvas.getContext('2d')

  resizeCanvas()
  window.addEventListener('resize', resizeCanvas)

  scoreEl = document.getElementById('score')
  bestEl = document.getElementById('best')
  livesEl = document.getElementById('lives')
  gameMessage = document.getElementById('game-message')
  messageText = document.getElementById('message-text')
  loginBtn = document.getElementById('login-btn')
  loginModal = document.getElementById('login-modal')

  bestEl.textContent = best

  setupControls()
  setupUI()
  createStarfield()
  startGame()
  refreshLeaderboard()
}

function resizeCanvas() {
  const wrapper = canvas.parentElement
  const rect = wrapper.getBoundingClientRect()
  canvas.width = rect.width
  canvas.height = rect.width * 0.75
  width = canvas.width
  height = canvas.height
  createStarfield()
}

function createStarfield() {
  stars = []
  for (let i = 0; i < 100; i++) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() * 2 + 0.5,
      speed: Math.random() * 0.5 + 0.1,
      hue: Math.random() * 360
    })
  }
}

function setupControls() {
  document.addEventListener('keydown', e => {
    initAudio() // Initialize on first interaction
    keys[e.code] = true
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault()
    }
  })

  document.addEventListener('keyup', e => {
    keys[e.code] = false
  })

  let lastTouchY = 0
  document.addEventListener('touchstart', e => {
    lastTouchY = e.touches[0].clientY
  }, { passive: true })

  document.addEventListener('touchmove', e => {
    const touchY = e.touches[0].clientY
    if (window.scrollY === 0 && touchY > lastTouchY) {
      e.preventDefault()
    }
  }, { passive: false })

  const btnThrust = document.getElementById('btn-thrust')
  const btnLeft = document.getElementById('btn-left')
  const btnRight = document.getElementById('btn-right')
  const btnFire = document.getElementById('btn-fire')

  const addTouchControl = (btn, code) => {
    btn.addEventListener('touchstart', e => { e.preventDefault(); initAudio(); keys[code] = true })
    btn.addEventListener('touchend', e => { e.preventDefault(); keys[code] = false })
  }

  addTouchControl(btnThrust, 'ArrowUp')
  addTouchControl(btnLeft, 'ArrowLeft')
  addTouchControl(btnRight, 'ArrowRight')
  addTouchControl(btnFire, 'Space')
}

function setupUI() {
  document.getElementById('new-game').addEventListener('click', startGame)
  document.getElementById('play-again').addEventListener('click', startGame)
  loginBtn.addEventListener('click', handleLoginClick)
  document.getElementById('login-extension').addEventListener('click', loginWithExtension)
  document.getElementById('login-privkey').addEventListener('click', loginWithPrivkey)
  document.getElementById('close-modal').addEventListener('click', closeModal)
  document.getElementById('refresh-leaderboard').addEventListener('click', refreshLeaderboard)
  loginModal.addEventListener('click', e => { if (e.target === loginModal) closeModal() })
  updateLoginUI()
}

function startGame() {
  score = 0
  lives = 3
  level = 1
  gameOver = false
  gameRunning = true
  asteroids = []
  bullets = []
  particles = []
  powerups = []
  rapidFire = 0
  spreadShot = 0
  shield = 0

  ship = {
    x: width / 2,
    y: height / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    invincible: INVINCIBILITY_TIME,
    trail: [],
    hue: 160
  }

  spawnWave()

  scoreEl.textContent = score
  livesEl.textContent = lives
  gameMessage.classList.remove('active')

  requestAnimationFrame(gameLoop)
}

function spawnWave() {
  const numAsteroids = Math.min(4 + level, 12)
  for (let i = 0; i < numAsteroids; i++) {
    spawnAsteroid(3)
  }
}

function spawnAsteroid(size, x, y) {
  const angle = Math.random() * Math.PI * 2
  const speed = ASTEROID_SPEED * (0.5 + Math.random() * 0.5) * (4 - size) / 2 * (1 + level * 0.1)

  if (x === undefined) {
    if (Math.random() < 0.5) {
      x = Math.random() < 0.5 ? 0 : width
      y = Math.random() * height
    } else {
      x = Math.random() * width
      y = Math.random() < 0.5 ? 0 : height
    }
  }

  // Different shape types for variety
  const shapeType = Math.floor(Math.random() * 4)

  asteroids.push({
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    size,
    radius: size * 15,
    rotation: 0,
    rotationSpeed: (Math.random() - 0.5) * 0.05,
    vertices: generateShape(size, shapeType),
    hue: Math.random() * 360,
    shapeType
  })
}

function generateShape(size, type) {
  const vertices = []
  const radius = size * 15

  switch (type) {
    case 0: // Classic asteroid
      const numVerts = 8 + Math.floor(Math.random() * 5)
      for (let i = 0; i < numVerts; i++) {
        const angle = (i / numVerts) * Math.PI * 2
        const r = radius * (0.7 + Math.random() * 0.3)
        vertices.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r })
      }
      break
    case 1: // Star shape
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2
        const r = i % 2 === 0 ? radius : radius * 0.5
        vertices.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r })
      }
      break
    case 2: // Hexagon
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2
        vertices.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius })
      }
      break
    case 3: // Diamond
      vertices.push({ x: 0, y: -radius })
      vertices.push({ x: radius * 0.6, y: 0 })
      vertices.push({ x: 0, y: radius })
      vertices.push({ x: -radius * 0.6, y: 0 })
      break
  }

  return vertices
}

function spawnParticles(x, y, count, hue, speed = 3, life = 60) {
  for (let i = 0; i < count && particles.length < MAX_PARTICLES; i++) {
    const angle = Math.random() * Math.PI * 2
    const vel = Math.random() * speed + speed * 0.5
    particles.push({
      x, y,
      vx: Math.cos(angle) * vel,
      vy: Math.sin(angle) * vel,
      life: Math.random() * life + life * 0.5,
      maxLife: life,
      hue: hue + Math.random() * 60 - 30,
      size: Math.random() * 3 + 1
    })
  }
}

function spawnExplosion(x, y, size, hue) {
  const count = size * 40
  spawnParticles(x, y, count, hue, size * 2, 80)
  screenShake = Math.min(screenShake + size * 3, 20)
}

function spawnPowerup(x, y) {
  if (Math.random() > 0.15) return // 15% chance

  const types = ['rapid', 'spread', 'shield', 'points']
  const type = types[Math.floor(Math.random() * types.length)]

  powerups.push({
    x, y,
    type,
    life: 300,
    hue: type === 'rapid' ? 0 : type === 'spread' ? 120 : type === 'shield' ? 200 : 60,
    pulse: 0
  })
}

function gameLoop() {
  if (!gameRunning) return

  update()
  render()

  if (!gameOver) {
    requestAnimationFrame(gameLoop)
  }
}

function update() {
  if (gameOver) return

  globalHue = (globalHue + 0.5) % 360

  // Update stars
  for (const star of stars) {
    star.x -= star.speed
    if (star.x < 0) {
      star.x = width
      star.y = Math.random() * height
    }
    star.hue = (star.hue + 0.2) % 360
  }

  // Screen shake decay
  if (screenShake > 0) screenShake *= 0.9

  // Power-up timers
  if (rapidFire > 0) rapidFire--
  if (spreadShot > 0) spreadShot--
  if (shield > 0) shield--

  // Ship rotation
  if (keys['ArrowLeft'] || keys['KeyA']) ship.angle -= SHIP_ROTATION
  if (keys['ArrowRight'] || keys['KeyD']) ship.angle += SHIP_ROTATION

  // Ship thrust
  const thrusting = keys['ArrowUp'] || keys['KeyW']
  if (thrusting) {
    ship.vx += Math.cos(ship.angle) * SHIP_THRUST
    ship.vy += Math.sin(ship.angle) * SHIP_THRUST
    playThrust()

    // Thrust particles
    if (Math.random() > 0.3) {
      const backAngle = ship.angle + Math.PI + (Math.random() - 0.5) * 0.5
      particles.push({
        x: ship.x - Math.cos(ship.angle) * SHIP_SIZE * 0.5,
        y: ship.y - Math.sin(ship.angle) * SHIP_SIZE * 0.5,
        vx: Math.cos(backAngle) * 3 + ship.vx * 0.5,
        vy: Math.sin(backAngle) * 3 + ship.vy * 0.5,
        life: 20,
        maxLife: 20,
        hue: 30 + Math.random() * 30,
        size: Math.random() * 3 + 2
      })
    }
  } else {
    stopThrust()
  }

  // Ship friction and movement
  ship.vx *= SHIP_FRICTION
  ship.vy *= SHIP_FRICTION
  ship.x += ship.vx
  ship.y += ship.vy
  ship.x = ((ship.x % width) + width) % width
  ship.y = ((ship.y % height) + height) % height

  // Ship trail
  ship.trail.unshift({ x: ship.x, y: ship.y, hue: ship.hue })
  if (ship.trail.length > TRAIL_LENGTH) ship.trail.pop()
  ship.hue = (ship.hue + 2) % 360

  // Invincibility
  if (ship.invincible > 0) ship.invincible--

  // Shooting
  const fireRate = rapidFire > 0 ? 5 : 12
  if (keys['Space'] && (!ship.lastShot || ship.lastShot <= 0)) {
    ship.lastShot = fireRate
    playShoot()

    const numBullets = spreadShot > 0 ? 5 : 1
    const spreadAngle = spreadShot > 0 ? 0.3 : 0

    for (let i = 0; i < numBullets; i++) {
      const angleOffset = spreadShot > 0 ? (i - 2) * spreadAngle : 0
      const bulletAngle = ship.angle + angleOffset

      bullets.push({
        x: ship.x + Math.cos(ship.angle) * SHIP_SIZE,
        y: ship.y + Math.sin(ship.angle) * SHIP_SIZE,
        vx: Math.cos(bulletAngle) * BULLET_SPEED + ship.vx * 0.5,
        vy: Math.sin(bulletAngle) * BULLET_SPEED + ship.vy * 0.5,
        life: BULLET_LIFETIME,
        hue: globalHue,
        trail: []
      })
    }
  }
  if (ship.lastShot > 0) ship.lastShot--

  // Update bullets
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i]

    // Trail
    b.trail.unshift({ x: b.x, y: b.y })
    if (b.trail.length > 6) b.trail.pop()

    b.x += b.vx
    b.y += b.vy
    b.x = ((b.x % width) + width) % width
    b.y = ((b.y % height) + height) % height
    b.life--
    b.hue = (b.hue + 5) % 360

    if (b.life <= 0) {
      spawnParticles(b.x, b.y, 5, b.hue, 1, 15)
      bullets.splice(i, 1)
    }
  }

  // Update asteroids
  for (const a of asteroids) {
    a.x += a.vx
    a.y += a.vy
    a.x = ((a.x % width) + width) % width
    a.y = ((a.y % height) + height) % height
    a.rotation += a.rotationSpeed
    a.hue = (a.hue + 0.5) % 360
  }

  // Update particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    p.x += p.vx
    p.y += p.vy
    p.vx *= 0.98
    p.vy *= 0.98
    p.life--

    if (p.life <= 0) {
      particles.splice(i, 1)
    }
  }

  // Update powerups
  for (let i = powerups.length - 1; i >= 0; i--) {
    const p = powerups[i]
    p.life--
    p.pulse = (p.pulse + 0.1) % (Math.PI * 2)

    if (p.life <= 0) {
      powerups.splice(i, 1)
      continue
    }

    // Check ship collision
    const dx = ship.x - p.x
    const dy = ship.y - p.y
    if (Math.sqrt(dx * dx + dy * dy) < 25) {
      playPowerup()
      switch (p.type) {
        case 'rapid': rapidFire = 300; break
        case 'spread': spreadShot = 300; break
        case 'shield': shield = 300; break
        case 'points': score += 500; scoreEl.textContent = score; break
      }
      spawnParticles(p.x, p.y, 30, p.hue, 4, 40)
      powerups.splice(i, 1)
    }
  }

  // Bullet vs asteroid collision
  for (let bi = bullets.length - 1; bi >= 0; bi--) {
    const b = bullets[bi]
    for (let ai = asteroids.length - 1; ai >= 0; ai--) {
      const a = asteroids[ai]
      const dx = b.x - a.x
      const dy = b.y - a.y

      if (Math.sqrt(dx * dx + dy * dy) < a.radius) {
        bullets.splice(bi, 1)

        const points = [100, 50, 20][a.size - 1]
        score += points
        scoreEl.textContent = score

        // Sound effects
        playExplosion(a.size)
        // Play melodic chime based on score
        if (Date.now() - lastChime > 50) {
          playChime((score / 50) % 12)
          lastChime = Date.now()
        }

        spawnExplosion(a.x, a.y, a.size, a.hue)

        if (a.size > 1) {
          spawnAsteroid(a.size - 1, a.x, a.y)
          spawnAsteroid(a.size - 1, a.x, a.y)
        } else {
          spawnPowerup(a.x, a.y)
        }

        asteroids.splice(ai, 1)
        break
      }
    }
  }

  // Ship vs asteroid collision
  if (ship.invincible === 0 && shield === 0) {
    for (const a of asteroids) {
      const dx = ship.x - a.x
      const dy = ship.y - a.y

      if (Math.sqrt(dx * dx + dy * dy) < a.radius + SHIP_SIZE * 0.6) {
        lives--
        livesEl.textContent = lives
        playDeath()
        stopThrust()

        spawnExplosion(ship.x, ship.y, 3, ship.hue)

        if (lives <= 0) {
          endGame()
        } else {
          ship.x = width / 2
          ship.y = height / 2
          ship.vx = 0
          ship.vy = 0
          ship.invincible = INVINCIBILITY_TIME
          ship.trail = []
        }
        break
      }
    }
  }

  // Next wave
  if (asteroids.length === 0) {
    level++
    spawnWave()
  }
}

function render() {
  // Apply screen shake
  ctx.save()
  if (screenShake > 0.5) {
    ctx.translate(
      (Math.random() - 0.5) * screenShake,
      (Math.random() - 0.5) * screenShake
    )
  }

  // Background with subtle gradient
  const gradient = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width * 0.7)
  gradient.addColorStop(0, '#0a0a15')
  gradient.addColorStop(1, '#000005')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)

  // Stars
  for (const star of stars) {
    ctx.fillStyle = `hsla(${star.hue}, 80%, 70%, ${0.3 + Math.sin(Date.now() * 0.001 + star.x) * 0.2})`
    ctx.beginPath()
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2)
    ctx.fill()
  }

  // Particles (behind everything)
  for (const p of particles) {
    const alpha = p.life / p.maxLife
    ctx.fillStyle = `hsla(${p.hue}, 100%, 60%, ${alpha})`
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2)
    ctx.fill()
  }

  // Power-ups
  for (const p of powerups) {
    const pulse = 1 + Math.sin(p.pulse) * 0.2
    const alpha = p.life < 60 ? p.life / 60 : 1

    // Glow
    ctx.fillStyle = `hsla(${p.hue}, 100%, 50%, ${alpha * 0.3})`
    ctx.beginPath()
    ctx.arc(p.x, p.y, 20 * pulse, 0, Math.PI * 2)
    ctx.fill()

    // Core
    ctx.fillStyle = `hsla(${p.hue}, 100%, 70%, ${alpha})`
    ctx.beginPath()
    ctx.arc(p.x, p.y, 10 * pulse, 0, Math.PI * 2)
    ctx.fill()

    // Symbol
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 12px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const sym = p.type === 'rapid' ? 'R' : p.type === 'spread' ? 'S' : p.type === 'shield' ? '0' : '$'
    ctx.fillText(sym, p.x, p.y)
  }

  // Bullet trails and bullets
  for (const b of bullets) {
    // Trail
    for (let i = 0; i < b.trail.length; i++) {
      const t = b.trail[i]
      const alpha = (1 - i / b.trail.length) * 0.5
      ctx.fillStyle = `hsla(${b.hue}, 100%, 70%, ${alpha})`
      ctx.beginPath()
      ctx.arc(t.x, t.y, 3 - i * 0.3, 0, Math.PI * 2)
      ctx.fill()
    }

    // Bullet with glow
    ctx.shadowColor = `hsl(${b.hue}, 100%, 50%)`
    ctx.shadowBlur = 10
    ctx.fillStyle = `hsl(${b.hue}, 100%, 80%)`
    ctx.beginPath()
    ctx.arc(b.x, b.y, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0
  }

  // Asteroids
  for (const a of asteroids) {
    ctx.save()
    ctx.translate(a.x, a.y)
    ctx.rotate(a.rotation)

    // Glow
    ctx.shadowColor = `hsl(${a.hue}, 100%, 50%)`
    ctx.shadowBlur = 15

    // Fill
    ctx.fillStyle = `hsla(${a.hue}, 70%, 30%, 0.5)`
    ctx.beginPath()
    ctx.moveTo(a.vertices[0].x, a.vertices[0].y)
    for (let i = 1; i < a.vertices.length; i++) {
      ctx.lineTo(a.vertices[i].x, a.vertices[i].y)
    }
    ctx.closePath()
    ctx.fill()

    // Stroke
    ctx.strokeStyle = `hsl(${a.hue}, 100%, 60%)`
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.shadowBlur = 0
    ctx.restore()
  }

  // Ship
  if (!gameOver) {
    // Ship trail
    for (let i = 0; i < ship.trail.length; i++) {
      const t = ship.trail[i]
      const alpha = (1 - i / ship.trail.length) * 0.4
      ctx.fillStyle = `hsla(${t.hue}, 100%, 60%, ${alpha})`
      ctx.beginPath()
      ctx.arc(t.x, t.y, SHIP_SIZE * 0.3 * (1 - i / ship.trail.length), 0, Math.PI * 2)
      ctx.fill()
    }

    // Ship visibility
    const visible = ship.invincible === 0 || Math.floor(ship.invincible / 5) % 2 === 0

    if (visible) {
      ctx.save()
      ctx.translate(ship.x, ship.y)
      ctx.rotate(ship.angle)

      // Shield effect
      if (shield > 0) {
        ctx.strokeStyle = `hsla(200, 100%, 60%, ${0.3 + Math.sin(Date.now() * 0.01) * 0.2})`
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(0, 0, SHIP_SIZE * 1.5, 0, Math.PI * 2)
        ctx.stroke()
      }

      // Ship glow
      ctx.shadowColor = `hsl(${ship.hue}, 100%, 50%)`
      ctx.shadowBlur = 15

      // Ship body
      ctx.strokeStyle = `hsl(${ship.hue}, 100%, 70%)`
      ctx.fillStyle = `hsla(${ship.hue}, 70%, 40%, 0.5)`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(SHIP_SIZE, 0)
      ctx.lineTo(-SHIP_SIZE * 0.7, -SHIP_SIZE * 0.6)
      ctx.lineTo(-SHIP_SIZE * 0.4, 0)
      ctx.lineTo(-SHIP_SIZE * 0.7, SHIP_SIZE * 0.6)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      // Thrust flame
      if (keys['ArrowUp'] || keys['KeyW']) {
        ctx.shadowColor = '#ff6600'
        ctx.strokeStyle = `hsl(${30 + Math.random() * 20}, 100%, 60%)`
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(-SHIP_SIZE * 0.5, -SHIP_SIZE * 0.3)
        ctx.lineTo(-SHIP_SIZE * (1 + Math.random() * 0.5), 0)
        ctx.lineTo(-SHIP_SIZE * 0.5, SHIP_SIZE * 0.3)
        ctx.stroke()
      }

      ctx.shadowBlur = 0
      ctx.restore()
    }
  }

  // Power-up indicators
  ctx.font = 'bold 10px sans-serif'
  ctx.textAlign = 'left'
  let indicatorY = 20
  if (rapidFire > 0) {
    ctx.fillStyle = `hsla(0, 100%, 60%, ${rapidFire > 60 ? 1 : rapidFire / 60})`
    ctx.fillText('RAPID FIRE', 10, indicatorY)
    indicatorY += 15
  }
  if (spreadShot > 0) {
    ctx.fillStyle = `hsla(120, 100%, 60%, ${spreadShot > 60 ? 1 : spreadShot / 60})`
    ctx.fillText('SPREAD SHOT', 10, indicatorY)
    indicatorY += 15
  }
  if (shield > 0) {
    ctx.fillStyle = `hsla(200, 100%, 60%, ${shield > 60 ? 1 : shield / 60})`
    ctx.fillText('SHIELD', 10, indicatorY)
  }

  ctx.restore()
}

async function endGame() {
  gameOver = true
  gameRunning = false

  // Big explosion
  spawnExplosion(ship.x, ship.y, 5, ship.hue)

  if (score > best) {
    best = score
    localStorage.setItem('asteroids-best', best)
    bestEl.textContent = best
  }

  messageText.textContent = 'Game Over!'
  gameMessage.classList.add('active')

  const user = nostr.getCurrentUser()
  if (user && score > 0) {
    try {
      const result = await nostr.publishScore(score)
      if (result) {
        messageText.textContent = 'Game Over! New high score saved!'
        setTimeout(refreshLeaderboard, 1500)
      }
    } catch (err) {
      console.error('Failed to publish score:', err)
      messageText.textContent = 'Game Over! (Save failed)'
    }
  }
}

function handleLoginClick() {
  const user = nostr.getCurrentUser()
  if (user) {
    nostr.logout()
    updateLoginUI()
  } else {
    loginModal.classList.add('active')
  }
}

async function loginWithExtension() {
  try {
    await nostr.loginWithExtension()
    closeModal()
    updateLoginUI()
    refreshLeaderboard()
  } catch (err) {
    alert(err.message)
  }
}

async function loginWithPrivkey() {
  const input = document.getElementById('privkey-input')
  try {
    await nostr.loginWithPrivkey(input.value)
    input.value = ''
    closeModal()
    updateLoginUI()
    refreshLeaderboard()
  } catch (err) {
    alert(err.message)
  }
}

function closeModal() {
  loginModal.classList.remove('active')
}

function updateLoginUI() {
  const user = nostr.getCurrentUser()
  if (user) {
    loginBtn.textContent = 'Logout'
    loginBtn.classList.add('logged-in')
  } else {
    loginBtn.textContent = 'Login'
    loginBtn.classList.remove('logged-in')
  }
}

async function refreshLeaderboard() {
  const list = document.getElementById('leaderboard-list')
  if (!list) return

  list.innerHTML = '<li class="loading">Loading...</li>'

  try {
    const scores = await nostr.fetchLeaderboard(10)

    if (scores.length === 0) {
      list.innerHTML = '<li class="empty">No scores yet. Be the first!</li>'
      return
    }

    const pubkeys = scores.map(s => s.pubkey)
    const metadata = await nostr.fetchMetadata(pubkeys)

    list.innerHTML = scores.map((entry, i) => {
      const meta = metadata.get(entry.pubkey)
      const displayName = meta?.name || nostr.formatPubkey(entry.pubkey)
      const profileUrl = `https://nostr.rocks/users/${entry.pubkey}`

      return `
        <li>
          <span class="rank">${i + 1}</span>
          <a href="${profileUrl}" target="_blank" class="player" title="${nostr.pubkeyToDid(entry.pubkey)}">${displayName}</a>
          <span class="score">${entry.score.toLocaleString()}</span>
        </li>
      `
    }).join('')
  } catch (err) {
    console.error('Failed to fetch leaderboard:', err)
    list.innerHTML = '<li class="error">Failed to load</li>'
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init)
} else {
  init()
}
