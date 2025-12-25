/**
 * Asteroids game with Nostr integration
 */

import * as nostr from './nostr.js'

// Canvas and context
let canvas, ctx
let width, height

// Game state
let ship, asteroids, bullets
let score = 0
let lives = 3
let best = parseInt(localStorage.getItem('asteroids-best')) || 0
let gameOver = false
let gameRunning = false

// Controls
const keys = {}

// UI elements
let scoreEl, bestEl, livesEl
let gameMessage, messageText
let loginBtn, loginModal

// Constants
const SHIP_SIZE = 15
const SHIP_THRUST = 0.1
const SHIP_FRICTION = 0.99
const SHIP_ROTATION = 0.08
const BULLET_SPEED = 8
const BULLET_LIFETIME = 60
const ASTEROID_SPEED = 2
const INVINCIBILITY_TIME = 120

// Initialize game
function init() {
  canvas = document.getElementById('game-canvas')
  ctx = canvas.getContext('2d')

  // Set canvas size
  resizeCanvas()
  window.addEventListener('resize', resizeCanvas)

  // Get UI elements
  scoreEl = document.getElementById('score')
  bestEl = document.getElementById('best')
  livesEl = document.getElementById('lives')
  gameMessage = document.getElementById('game-message')
  messageText = document.getElementById('message-text')
  loginBtn = document.getElementById('login-btn')
  loginModal = document.getElementById('login-modal')

  // Set initial best
  bestEl.textContent = best

  // Setup controls
  setupControls()

  // Setup UI handlers
  setupUI()

  // Start game
  startGame()

  // Load leaderboard
  refreshLeaderboard()
}

function resizeCanvas() {
  const wrapper = canvas.parentElement
  const rect = wrapper.getBoundingClientRect()
  canvas.width = rect.width
  canvas.height = rect.width * 0.75 // 4:3 aspect ratio
  width = canvas.width
  height = canvas.height
}

function setupControls() {
  // Keyboard
  document.addEventListener('keydown', e => {
    keys[e.code] = true
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault()
    }
  })

  document.addEventListener('keyup', e => {
    keys[e.code] = false
  })

  // Prevent pull-to-refresh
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

  // Mobile controls
  const btnThrust = document.getElementById('btn-thrust')
  const btnLeft = document.getElementById('btn-left')
  const btnRight = document.getElementById('btn-right')
  const btnFire = document.getElementById('btn-fire')

  const addTouchControl = (btn, code) => {
    btn.addEventListener('touchstart', e => {
      e.preventDefault()
      keys[code] = true
    })
    btn.addEventListener('touchend', e => {
      e.preventDefault()
      keys[code] = false
    })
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

  loginModal.addEventListener('click', e => {
    if (e.target === loginModal) closeModal()
  })

  // Check login state
  updateLoginUI()
}

function startGame() {
  // Reset state
  score = 0
  lives = 3
  gameOver = false
  gameRunning = true
  asteroids = []
  bullets = []

  // Create ship
  ship = {
    x: width / 2,
    y: height / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    invincible: 0
  }

  // Create initial asteroids
  for (let i = 0; i < 5; i++) {
    spawnAsteroid(3)
  }

  // Update UI
  scoreEl.textContent = score
  livesEl.textContent = lives
  gameMessage.classList.remove('active')

  // Start game loop
  if (!gameRunning) return
  requestAnimationFrame(gameLoop)
}

function spawnAsteroid(size, x, y) {
  const angle = Math.random() * Math.PI * 2
  const speed = ASTEROID_SPEED * (0.5 + Math.random() * 0.5) * (4 - size) / 2

  // If no position given, spawn at edge
  if (x === undefined) {
    if (Math.random() < 0.5) {
      x = Math.random() < 0.5 ? 0 : width
      y = Math.random() * height
    } else {
      x = Math.random() * width
      y = Math.random() < 0.5 ? 0 : height
    }
  }

  asteroids.push({
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    size,
    radius: size * 15,
    vertices: generateAsteroidShape(size)
  })
}

function generateAsteroidShape(size) {
  const vertices = []
  const numVertices = 8 + Math.floor(Math.random() * 5)
  const radius = size * 15

  for (let i = 0; i < numVertices; i++) {
    const angle = (i / numVertices) * Math.PI * 2
    const r = radius * (0.7 + Math.random() * 0.3)
    vertices.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r })
  }

  return vertices
}

function gameLoop(timestamp) {
  if (!gameRunning) return

  update()
  render()

  if (!gameOver) {
    requestAnimationFrame(gameLoop)
  }
}

function update() {
  if (gameOver) return

  // Ship rotation
  if (keys['ArrowLeft'] || keys['KeyA']) {
    ship.angle -= SHIP_ROTATION
  }
  if (keys['ArrowRight'] || keys['KeyD']) {
    ship.angle += SHIP_ROTATION
  }

  // Ship thrust
  if (keys['ArrowUp'] || keys['KeyW']) {
    ship.vx += Math.cos(ship.angle) * SHIP_THRUST
    ship.vy += Math.sin(ship.angle) * SHIP_THRUST
  }

  // Ship friction
  ship.vx *= SHIP_FRICTION
  ship.vy *= SHIP_FRICTION

  // Ship movement with wrap
  ship.x += ship.vx
  ship.y += ship.vy
  ship.x = ((ship.x % width) + width) % width
  ship.y = ((ship.y % height) + height) % height

  // Invincibility countdown
  if (ship.invincible > 0) ship.invincible--

  // Shooting
  if (keys['Space'] && !ship.shooting) {
    ship.shooting = true
    bullets.push({
      x: ship.x + Math.cos(ship.angle) * SHIP_SIZE,
      y: ship.y + Math.sin(ship.angle) * SHIP_SIZE,
      vx: Math.cos(ship.angle) * BULLET_SPEED + ship.vx,
      vy: Math.sin(ship.angle) * BULLET_SPEED + ship.vy,
      life: BULLET_LIFETIME
    })
  }
  if (!keys['Space']) ship.shooting = false

  // Update bullets
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i]
    b.x += b.vx
    b.y += b.vy
    b.x = ((b.x % width) + width) % width
    b.y = ((b.y % height) + height) % height
    b.life--

    if (b.life <= 0) {
      bullets.splice(i, 1)
    }
  }

  // Update asteroids
  for (const a of asteroids) {
    a.x += a.vx
    a.y += a.vy
    a.x = ((a.x % width) + width) % width
    a.y = ((a.y % height) + height) % height
  }

  // Collision detection: bullets vs asteroids
  for (let bi = bullets.length - 1; bi >= 0; bi--) {
    const b = bullets[bi]
    for (let ai = asteroids.length - 1; ai >= 0; ai--) {
      const a = asteroids[ai]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const dist = Math.sqrt(dx * dx + dy * dy)

      if (dist < a.radius) {
        // Hit!
        bullets.splice(bi, 1)

        // Score based on size
        const points = [100, 50, 20][a.size - 1]
        score += points
        scoreEl.textContent = score

        // Split asteroid
        if (a.size > 1) {
          spawnAsteroid(a.size - 1, a.x, a.y)
          spawnAsteroid(a.size - 1, a.x, a.y)
        }

        asteroids.splice(ai, 1)
        break
      }
    }
  }

  // Collision detection: ship vs asteroids
  if (ship.invincible === 0) {
    for (const a of asteroids) {
      const dx = ship.x - a.x
      const dy = ship.y - a.y
      const dist = Math.sqrt(dx * dx + dy * dy)

      if (dist < a.radius + SHIP_SIZE * 0.6) {
        // Hit!
        lives--
        livesEl.textContent = lives

        if (lives <= 0) {
          endGame()
        } else {
          // Reset ship
          ship.x = width / 2
          ship.y = height / 2
          ship.vx = 0
          ship.vy = 0
          ship.invincible = INVINCIBILITY_TIME
        }
        break
      }
    }
  }

  // Spawn more asteroids if needed
  if (asteroids.length === 0) {
    const numAsteroids = Math.min(5 + Math.floor(score / 1000), 10)
    for (let i = 0; i < numAsteroids; i++) {
      spawnAsteroid(3)
    }
  }
}

function render() {
  // Clear
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, width, height)

  // Draw asteroids
  ctx.strokeStyle = '#888'
  ctx.lineWidth = 2
  for (const a of asteroids) {
    ctx.beginPath()
    ctx.moveTo(a.x + a.vertices[0].x, a.y + a.vertices[0].y)
    for (let i = 1; i < a.vertices.length; i++) {
      ctx.lineTo(a.x + a.vertices[i].x, a.y + a.vertices[i].y)
    }
    ctx.closePath()
    ctx.stroke()
  }

  // Draw bullets
  ctx.fillStyle = '#fff'
  for (const b of bullets) {
    ctx.beginPath()
    ctx.arc(b.x, b.y, 2, 0, Math.PI * 2)
    ctx.fill()
  }

  // Draw ship
  if (!gameOver) {
    // Flicker when invincible
    if (ship.invincible === 0 || Math.floor(ship.invincible / 5) % 2 === 0) {
      ctx.save()
      ctx.translate(ship.x, ship.y)
      ctx.rotate(ship.angle)

      ctx.strokeStyle = '#00ff88'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(SHIP_SIZE, 0)
      ctx.lineTo(-SHIP_SIZE * 0.7, -SHIP_SIZE * 0.6)
      ctx.lineTo(-SHIP_SIZE * 0.4, 0)
      ctx.lineTo(-SHIP_SIZE * 0.7, SHIP_SIZE * 0.6)
      ctx.closePath()
      ctx.stroke()

      // Thrust flame
      if (keys['ArrowUp'] || keys['KeyW']) {
        ctx.strokeStyle = '#ff6600'
        ctx.beginPath()
        ctx.moveTo(-SHIP_SIZE * 0.5, -SHIP_SIZE * 0.3)
        ctx.lineTo(-SHIP_SIZE * 1.2, 0)
        ctx.lineTo(-SHIP_SIZE * 0.5, SHIP_SIZE * 0.3)
        ctx.stroke()
      }

      ctx.restore()
    }
  }
}

async function endGame() {
  gameOver = true
  gameRunning = false

  // Update best score
  if (score > best) {
    best = score
    localStorage.setItem('asteroids-best', best)
    bestEl.textContent = best
  }

  messageText.textContent = 'Game Over!'
  gameMessage.classList.add('active')

  // Publish score if logged in
  const user = nostr.getCurrentUser()
  if (user && score > 0) {
    try {
      const result = await nostr.publishScore(score)
      if (result) {
        console.log('Score published to Nostr!')
        messageText.textContent = 'Game Over! New high score saved!'
        setTimeout(refreshLeaderboard, 1500)
      }
    } catch (err) {
      console.error('Failed to publish score:', err)
      messageText.textContent = 'Game Over! (Save failed)'
    }
  }
}

// Login handling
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

// Leaderboard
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

// Start when DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init)
} else {
  init()
}
