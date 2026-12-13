import { cameraLabel, cards, get, guide, highlight, notify, showMode, showSound } from './hud'
import { createStage } from './stage'
import { handTracker, type Gesture } from './hands'
import { Sound } from './audio'

const canvas = get('scene') as HTMLCanvasElement
const stage = createStage(canvas)
const sound = new Sound()
let selected = 0
let activePointer: number | null = null
let idleTimer = 0
let chargeStart = 0
let gesture: Gesture | undefined
let webcam = false
let input: 'Mouse' | 'Touch' = matchMedia('(pointer: coarse)').matches ? 'Touch' : 'Mouse'
showMode(input)

function charge(on: boolean) {
  if (on === !!chargeStart) return
  chargeStart = on ? performance.now() : 0
  stage.charge(on)
  if (on) sound.charge()
}
function cast(index = selected) {
  const energy = chargeStart ? Math.min(1, (performance.now() - chargeStart) / 950) : 0
  selected = index
  highlight(index)
  stage.select(index)
  stage.cast(energy)
  charge(false)
  sound.cast(index, energy)
}
function returnWhenIdle() {
  clearTimeout(idleTimer)
  idleTimer = window.setTimeout(() => {
    if (activePointer === null && !gesture) stage.reset()
  }, 3200)
}
function pointerAim(event: PointerEvent) {
  if (gesture || !event.isPrimary) return
  input = event.pointerType === 'touch' ? 'Touch' : 'Mouse'
  if (!webcam) showMode(input)
  stage.move(event.clientX / innerWidth, event.clientY / innerHeight)
  returnWhenIdle()
}
canvas.addEventListener('pointermove', pointerAim)
canvas.addEventListener('pointerdown', (event) => {
  if (gesture || activePointer !== null || event.button !== 0 || !event.isPrimary) return
  activePointer = event.pointerId
  canvas.setPointerCapture(activePointer)
  pointerAim(event)
  charge(true)
})
canvas.addEventListener('pointerup', (event) => {
  if (event.pointerId !== activePointer) return
  activePointer = null
  pointerAim(event)
  cast()
})
function cancelPointer() {
  activePointer = null
  charge(false)
  returnWhenIdle()
}
canvas.addEventListener('pointercancel', cancelPointer)
canvas.addEventListener('lostpointercapture', (e) => {
  if (e.pointerId === activePointer) cancelPointer()
})
canvas.oncontextmenu = (e) => e.preventDefault()
window.addEventListener('blur', cancelPointer)
window.addEventListener('keydown', (e) => {
  if (guide.open || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
  if (/^[1-6]$/.test(e.key)) cast(Number(e.key) - 1)
})
cards.forEach((card, i) => {
  card.onclick = () => {
    if (!gesture) stage.reset(true)
    cast(i)
  }
})
get('sound').onclick = () => {
  sound.toggle()
  showSound(sound.enabled)
}

const reads: Record<Gesture, string> = {
  'Open Palm': 'Open Palm · Charging',
  Fist: 'Fist · Burst',
  Pinch: 'Pinch · Vortex',
  'Two-Hand Spread': 'Two Hands · Portal',
  'Peace Sign': 'Peace · Eclipse',
  Aiming: 'Hand · Aiming',
}
const toggle = handTracker(get('skeleton') as HTMLCanvasElement, {
  state(status, reason) {
    cameraLabel(status)
    webcam = status === 'active'
    if (webcam) {
      showMode('Webcam', 'Looking for hands')
      notify('Show your palm to aim and charge.', 2600)
    } else {
      showMode(input)
      if (status === 'pending') notify('Connecting webcam and hand tracking…', 0)
      else notify(reason ?? '')
    }
  },
  frame(frame) {
    if (!frame || guide.open) {
      if (gesture) {
        gesture = undefined
        charge(false)
        returnWhenIdle()
        showMode('Webcam', 'Looking for hands')
      }
      return
    }
    if (activePointer !== null) return
    if (!gesture) notify('')
    stage.move(frame.x, frame.y)
    const pose = frame.gesture
    if (pose !== gesture) {
      gesture = pose
      showMode('Webcam', reads[pose])
      if (pose === 'Fist') cast()
      else if (pose === 'Pinch') cast(2)
      else if (pose === 'Two-Hand Spread') cast(3)
      else if (pose === 'Peace Sign') cast(5)
    }
    charge(pose === 'Open Palm')
  },
})
get('webcam').onclick = () => {
  sound.unlock()
  void toggle()
}
