import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { u, spells } from './common'
import { courtyard } from './court'
import { effects, handTrail } from './effects'
import { ambientEmbers, lamps } from './pelita'

export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  const camera = new T.PerspectiveCamera((2 * Math.atan(450 / 1150) * 180) / Math.PI, 1, 1, 3200)
  camera.position.z = 1150
  const scene = new T.Scene()
  const fx = effects()
  const lights = lamps()
  const trail = handTrail()
  scene.add(courtyard(), lights, ambientEmbers(), trail.trail, fx.root, fx.pulse)
  const composer = new EffectComposer(renderer)
  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.075, 0.06, 0.95)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  // Lower the post-processing resolution during sustained slow frames.
  // Keep the canvas and HUD at native resolution.
  let pixelRatio = 1,
    quality = 1,
    frames = 0,
    cost = 0
  function updateQuality(level: number) {
    quality = level
    const scale = quality * pixelRatio
    composer.setPixelRatio(scale)
    bloom.setSize(innerWidth * scale * 0.57, innerHeight * scale * 0.57)
  }
  function profile(ms: number) {
    if (ms <= 0 || ms > 550 || document.hidden) return
    cost += ms
    if (++frames < 35) return
    const mean = cost / frames
    const floor = Math.min(1, Math.max(0.58, 0.86 / pixelRatio))
    if (mean > 32 && quality > floor) updateQuality(Math.max(floor, quality - 0.16))
    if (mean < 18 && quality < 1) updateQuality(Math.min(1, quality + 0.08))
    frames = cost = 0
  }
  const target = new T.Vector2(0, 87)
  const base = new T.Vector2(0, 87)
  let holding = false,
    moving = false
  function resize() {
    const w = innerWidth,
      h = innerHeight
    u.uWidth.value = (w / h) * 900
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    base.y = w < h ? 53 : Math.max(87, Math.min(109, 132000 / h - 76))
    target.copy(base)
    pixelRatio = Math.min(devicePixelRatio, 2, Math.sqrt(3100000 / (w * h)))
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(w, h)
    composer.setSize(w, h)
    updateQuality(1)
    frames = cost = 0
  }
  window.addEventListener('resize', resize)
  resize()
  function select(index: number) {
    bloom.strength = [0.075, 0.24, 0.096, 0.126, 0.18, 0.103][index]
    fx.select(index)
    u.uSpell.value = index
    u.uGold.value.fromArray(spells[index].color)
    u.uEdge.value.fromArray(spells[index].edge)
  }
  select(0)
  const aim = u.uAim.value,
    look = u.uLook.value
  let previous = performance.now()
  function tick(now: number) {
    profile(now - previous)
    const dt = Math.max(0.001, Math.min(0.083, (now - previous) / 1000))
    previous = now
    const time = (u.uTime.value += dt)
    const charge = (u.uCharge.value = T.MathUtils.damp(
      u.uCharge.value,
      holding ? 1 : 0,
      holding ? 2.4 : 6,
      dt,
    ))
    u.uFlow.value += dt * (1 + charge * 1.45)
    const age = (u.uAge.value += dt)
    const flash = (u.uFlash.value = Math.exp(-age * 5.2))
    aim.lerp(target, 1 - Math.exp(-dt * 22))
    look.x = T.MathUtils.damp(look.x, (aim.x / u.uWidth.value) * 2, 4, dt)
    look.y = T.MathUtils.damp(look.y, (aim.y - 87) / 450, 4, dt)
    const scale = Math.min(1, u.uWidth.value / 560) * Math.min(1, innerHeight / 430)
    u.uScale.value = scale * (1 + charge * 0.09 + flash * 0.24)
    trail.update(aim, time, moving)
    fx.pulse.position.set(u.uImpact.value.x, u.uImpact.value.y, 0)
    fx.pulse.scale.setScalar(u.uScale.value * (0.86 + u.uPower.value * 0.48))
    fx.root.position.set(aim.x, aim.y + 4 * Math.sin(time * 1.54), 0)
    fx.root.scale.setScalar(u.uScale.value)
    fx.keris.rotation.y = Math.sin(time * 0.84) * 0.29 + look.x * 0.41
    fx.keris.rotation.z = 0.048 * Math.cos(time * 1.14) - 0.05 * look.x
    fx.pulse.visible = age < 1.36
    lights.visible = u.uWidth.value > 1000
    if (lights.visible) {
      lights.children.forEach((lamp, i) => {
        lamp.position.set((i ? 1 : -1) * u.uWidth.value * 0.348 - look.x * 21, -169 - look.y * 8, 90)
      })
    }
    composer.render()
  }
  renderer.setAnimationLoop(tick)
  return {
    select,
    move(x: number, y: number) {
      moving = true
      target.set((x - 0.5) * u.uWidth.value, (0.5 - y) * 900)
    },
    reset(immediate = false) {
      moving = false
      target.copy(base)
      if (immediate) aim.copy(base)
    },
    charge(on: boolean) {
      holding = on
    },
    cast(energy: number) {
      u.uImpact.value.copy(target)
      aim.copy(target)
      u.uPower.value = energy
      holding = false
      u.uAge.value = 0
    },
  }
}
