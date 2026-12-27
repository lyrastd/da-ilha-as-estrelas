import * as THREE from 'three';
import { CONFIG } from './config';
import { clamp, lerp, smoothstep } from './noise';
import { colliderRadiusAt, groundHeight, type CircleCollider } from './island';
import { cachedGrid } from './spatial';
import {
  ACTIVE_ISLAND, CREATIVE_MODE, SEA_LIMIT_RADIUS, seaCurrentAt,
} from './world';
import {
  creativeFlightSpeed, creativeFlightVerticalVelocity, isDoubleTap,
} from './creative';
import {
  THIRD_PERSON_ZOOM, advanceVehicleCamera, cameraRetreatFraction,
  centerVehicleCameraAngles, initialVehicleCameraState,
  noteVehicleCameraOrbit, smoothCameraDistance, zoomCameraDistance,
  type VehicleCameraState,
} from './third-person';

/** Pose e propulsão da embarcação pilotada (resources entrega). */
export interface VehicleCameraPose {
  kind: string;
  x: number; y: number; z: number; rot: number;
  speed: number;
  propelling: boolean;
  throttle: number | null;
  baseDistance: number;
  minDistance: number;
  maxDistance: number;
  targetHeight: number;
}

/** Raio do corpo do jogador para colisão com troncos/pedras grandes. */
const PLAYER_RADIUS = 0.35;

/**
 * Jogador em primeira pessoa da Camada 1.
 * Desktop: WASD/setas, Shift corre, Espaço pula, mouse olha
 * (pointer lock ao clicar; arrastar também funciona).
 * Celular: joystick virtual move, arrastar na tela olha, botões pulam/correm.
 * Colisão com a altura do terreno e push-out circular contra troncos e
 * pedras grandes.
 *
 * Água (nível do mar = y 0): vadear no raso desacelerando; em água funda,
 * nado na superfície com balanço de onda, Espaço sobe e Ctrl/C mergulha
 * (olhar para baixo e avançar também desce); no celular os botões viram
 * SUBIR/MERGULHAR enquanto nada. Sem oxigênio nesta camada.
 * Mar aberto (v15): corrente por rota (world.ts) — no canal entre
 * as ilhas é contrária moderada e nadar cruza cansando; fora da
 * rota empurra de volta sem nunca igualar o nado, sem ponto onde
 * o jogador fica preso sem se mover.
 */
export class Player {
  readonly position = new THREE.Vector3();
  private yaw = Math.PI; // olhando para -Z (centro da ilha a partir da praia sul)
  private pitch = -0.04;
  private velocityY = 0;
  private grounded = true;

  private keys = new Set<string>();
  private joyVector = { x: 0, y: 0 };
  private touchRun = false;
  private jumpQueued = false;
  private interacted = false;
  onFirstInteract: (() => void) | null = null;

  /** Modo de locomoção atual; 'swim' troca controles e botões. */
  private mode: 'land' | 'swim' = 'land';
  /** Velocidade vertical suavizada do nado (subir/mergulhar/boiar). */
  private swimVelocityY = 0;
  private bobPhase = 0;
  /** 0 = câmera fora d'água, 1 = submersa (suavizado, para névoa/cor). */
  submersion = 0;
  /**
   * Cansaço de nadar em mar aberto (v15): 0 descansado, 1 no teto.
   * Sobe nadando longe da costa, desce descansando/perto da terra;
   * no teto o nado perde 22% — ainda vence a corrente do canal.
   */
  swimFatigue = 0;
  /** Embarcado (v12): o barco move o corpo; aqui só o olhar. */
  private boatModeValue = false;
  /**
   * Câmera do veículo no leme (Camada 7 · v25): ao assumir o
   * leme ela entra afastada/orbitando mesmo vindo da primeira
   * pessoa; P/botão volta à primeira pessoa do leme sem mudar
   * a preferência de fora da embarcação.
   */
  vehicleCameraEnabled = true;
  private vehicleCameraPose: VehicleCameraPose | null = null;
  private vehicleCameraState: VehicleCameraState =
    initialVehicleCameraState();
  private vehicleZoom: number | null = null;
  private vehicleZoomShown = 0;

  get boatMode(): boolean {
    return this.boatModeValue;
  }

  set boatMode(on: boolean) {
    if (this.boatModeValue === on) return;
    this.boatModeValue = on;
    if (on) {
      // Cada vez que assume o leme, a câmera do veículo entra;
      // voltar à primeira pessoa é gesto do jogador no leme.
      this.vehicleCameraEnabled = true;
      this.vehicleCameraState = initialVehicleCameraState();
      this.vehicleZoom = null;
      this.vehicleZoomShown = 0;
    } else {
      this.vehicleCameraPose = null;
    }
    this.applyCamera();
  }

  get vehicleCameraActive(): boolean {
    return this.boatMode && this.vehicleCameraEnabled;
  }

  /** P/botão no leme: câmera do veículo ↔ primeira pessoa. */
  toggleVehicleCamera(): boolean {
    if (!this.boatMode) return false;
    this.vehicleCameraEnabled = !this.vehicleCameraEnabled;
    if (this.vehicleCameraEnabled) {
      this.vehicleCameraState = initialVehicleCameraState();
      this.pitch = clamp(this.pitch, -1.05, 0.4);
    }
    this.applyCamera();
    return this.vehicleCameraEnabled;
  }
  /**
   * Sobre o convés (Camada 7 · v7): anda livre em relação à
   * embarcação, mas o corpo pertence ao casco — corrente do
   * mar, vau e modo de nado leem o fundo sob o barco e não
   * podem empurrar quem está parado no convés em movimento.
   * O main sincroniza do resources a cada quadro.
   */
  deckMode = false;
  /**
   * Terceira pessoa (Camada 7 · v16): câmera recua sobre o
   * ombro e o corpo (modelo do morador, em resources) aparece;
   * a mira continua a mesma — recuo paralelo ao olhar, sem
   * mudar direção nem alcance de interação.
   */
  thirdPerson = false;
  private cameraDistance = 0;
  /** Zoom da terceira pessoa no scroll (v25). */
  private thirdPersonZoom: number = THIRD_PERSON_ZOOM.initial;
  private thirdPersonZoomShown: number = THIRD_PERSON_ZOOM.initial;
  onThirdPersonChange: ((on: boolean) => void) | null = null;
  /** Leme com controles na tela: mouse livre, sem pointer lock. */
  pointerLockBlocked = false;

  setThirdPerson(on: boolean): void {
    if (this.thirdPerson === on) return;
    this.thirdPerson = on;
    this.onThirdPersonChange?.(on);
    this.applyCamera();
  }

  toggleThirdPerson(): boolean {
    this.setThirdPerson(!this.thirdPerson);
    return this.thirdPerson;
  }

  /** Bancada: distância atual da câmera atrás do olho. */
  get cameraRetreat(): number {
    return this.cameraDistance;
  }

  /**
   * Scroll do mouse (v25): em terceira pessoa aproxima/afasta
   * do personagem; na câmera do veículo, da embarcação. Na
   * primeira pessoa devolve false e o scroll continua trocando
   * o espaço da barra (resources).
   */
  handleCameraWheel(deltaY: number, deltaMode: number): boolean {
    if (this.vehicleCameraActive) {
      const pose = this.vehicleCameraPose;
      const min = pose?.minDistance ?? 4;
      const max = pose?.maxDistance ?? 24;
      const current = this.vehicleZoom ?? pose?.baseDistance ?? 8;
      this.vehicleZoom = zoomCameraDistance(
        current, deltaY, deltaMode, min, max,
      );
      if (this.vehicleZoomShown <= 0) {
        this.vehicleZoomShown = current;
      }
      this.applyCamera();
      return true;
    }
    if (this.thirdPerson && !this.boatMode) {
      this.thirdPersonZoom = zoomCameraDistance(
        this.thirdPersonZoom, deltaY, deltaMode,
        THIRD_PERSON_ZOOM.min, THIRD_PERSON_ZOOM.max,
      );
      return true;
    }
    return false;
  }

  /**
   * Quadro da câmera do veículo (v25): resources entrega pose/
   * propulsão reais depois de mover o casco; aqui a regra de
   * centralizar (ao acelerar / após orbitar em movimento) e o
   * zoom suavizado assentam antes do syncCamera do main.
   */
  updateVehicleCamera(
    dt: number, pose: VehicleCameraPose | null,
  ): void {
    this.vehicleCameraPose = pose;
    if (!this.vehicleCameraActive || !pose) return;
    if (this.vehicleZoom === null) {
      this.vehicleZoom = pose.baseDistance;
      this.vehicleZoomShown = pose.baseDistance;
    }
    this.vehicleZoom = clamp(
      this.vehicleZoom, pose.minDistance, pose.maxDistance,
    );
    this.vehicleCameraState = advanceVehicleCamera(
      this.vehicleCameraState,
      {
        speed: pose.speed,
        propelling: pose.propelling,
        throttle: pose.throttle,
      },
      dt,
    );
    if (this.vehicleCameraState.centering) {
      const centered = centerVehicleCameraAngles(
        this.yaw, this.pitch, pose.rot, dt,
      );
      this.yaw = centered.yaw;
      this.pitch = centered.pitch;
      if (centered.done) {
        this.vehicleCameraState = {
          ...this.vehicleCameraState, centering: false,
        };
      }
    }
    const t = 1 - Math.exp(-Math.max(0, dt) * 10);
    this.vehicleZoomShown += (this.vehicleZoom - this.vehicleZoomShown) * t;
    this.applyCamera();
  }

  /** Estado da câmera para bancada/teste (v25). */
  cameraState(): Record<string, unknown> {
    return {
      mode: this.vehicleCameraActive ? 'veiculo'
        : this.boatMode ? 'primeira-leme'
          : this.thirdPerson ? 'terceira' : 'primeira',
      thirdPersonPreference: this.thirdPerson,
      vehicleCameraEnabled: this.vehicleCameraEnabled,
      thirdPersonZoom: Number(this.thirdPersonZoom.toFixed(2)),
      vehicleZoom: this.vehicleZoom === null
        ? null : Number(this.vehicleZoom.toFixed(2)),
      orbitIdle: Number(this.vehicleCameraState.orbitIdle.toFixed(2)),
      centering: this.vehicleCameraState.centering,
      yaw: Number(this.yaw.toFixed(3)),
      pitch: Number(this.pitch.toFixed(3)),
    };
  }

  get groundedNow(): boolean {
    return this.grounded;
  }

  get verticalVelocity(): number {
    return this.flying ? this.flightVelocityY
      : this.mode === 'swim' ? this.swimVelocityY : this.velocityY;
  }

  get viewPitch(): number {
    return this.pitch;
  }
  /**
   * Fraqueza da Camada 6: resources calcula fome/sede/saúde e
   * entrega só os efeitos — velocidade menor e tremor de mira,
   * graduais, sem travar nem deformar a pose da mão (filha da câmera).
   */
  survivalSpeedFactor = 1;
  survivalAimTremor = 0;
  private tremorTime = 0;
  /**
   * Voo do modo criativo (Camada 6 · v3): duplo toque rápido no
   * espaço liga/desliga; Espaço sobe, Ctrl/C desce, Shift acelera
   * e descer até o chão pousa voltando ao normal.
   */
  private flying = false;
  private flightVelocityY = 0;
  private lastSpaceTapAt = 0;
  onFlightChange: ((state: 'ligar' | 'desligar' | 'pouso') => void) | null = null;

  get isFlying(): boolean {
    return this.flying;
  }
  /** Entrada atual para quem rema (teclado + joystick). */
  inputState(): { x: number; z: number; run: boolean } {
    let x = this.joyVector.x;
    let z = this.joyVector.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    return {
      x: clamp(x, -1, 1), z: clamp(z, -1, 1),
      run: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchRun,
    };
  }
  /** Saindo do nado para a praia: sobe o olho suavemente até o chão. */
  private exitBlend = false;
  private touchUp = false;
  private touchDown = false;
  private btnJump: HTMLElement | null = null;
  private btnRun: HTMLElement | null = null;

  get swimming(): boolean {
    return this.mode === 'swim';
  }

  /** Yaw atual da câmera no mundo (0 = olhando -Z). */
  get viewYaw(): number {
    return this.yaw;
  }

  /**
   * Gira a visão junto com a embarcação (Camada 7 · v5): no
   * leme e sobre o convés o ângulo escolhido é em relação ao
   * casco — quando ele vira, a visão vira o mesmo tanto e o
   * jogador continua olhando para onde escolheu em relação
   * ao barco, não preso à direção do mundo.
   */
  rotateView(deltaYaw: number): void {
    if (!Number.isFinite(deltaYaw) || deltaYaw === 0) return;
    this.yaw += deltaYaw;
    this.applyCamera();
  }

  /** Bancada visual: posiciona a câmera e congela a física. */
  placeForBench(
    x: number, y: number, z: number, yaw: number, pitch: number,
  ): void {
    this.flying = false;
    this.flightVelocityY = 0;
    this.position.set(x, y, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.velocityY = 0;
    this.swimVelocityY = 0;
    this.submersion = smoothstep(0.08, -0.3, y);
    this.applyCamera();
  }

  /** Troca os colisores estáticos (rebasing da travessia, v16). */
  setColliders(colliders: readonly CircleCollider[]): void {
    this.colliders = colliders;
  }

  private pointerRelockTimers: number[] = [];

  /**
   * Trava o cursor na mira (desktop). Devolve false em touch
   * ou se já está travado; recusa do navegador (cooldown após
   * Esc) é engolida — quem chama agenda nova tentativa.
   */
  lockPointer(): boolean {
    if (document.body.classList.contains('touch')) return false;
    if (document.pointerLockElement === this.canvas) return true;
    try {
      const result = this.canvas.requestPointerLock?.() as
        unknown as Promise<void> | undefined;
      result?.catch(() => undefined);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Ao fechar modal, trava de volta na mira (Camada 6 · v2).
   * Tenta na hora e de novo após o cooldown que o navegador
   * impõe depois do Esc; se outro modal abrir no meio, para.
   */
  schedulePointerRelock(canLock: () => boolean): void {
    this.cancelPointerRelock();
    if (document.body.classList.contains('touch')) return;
    for (const delay of [0, 380, 920, 1480]) {
      const timer = window.setTimeout(() => {
        if (canLock()) this.lockPointer();
      }, delay);
      this.pointerRelockTimers.push(timer);
    }
  }

  cancelPointerRelock(): void {
    for (const timer of this.pointerRelockTimers) {
      window.clearTimeout(timer);
    }
    this.pointerRelockTimers = [];
  }

  /** Menu aberto: solta teclas/joystick para não andar sozinho. */
  clearInput(): void {
    this.keys.clear();
    this.joyVector = { x: 0, y: 0 };
    this.jumpQueued = false;
    this.touchUp = false;
    this.touchDown = false;
    this.lastSpaceTapAt = 0;
  }

  /** Modal/menu aberto: espaço é da interface, não do voo/pulo. */
  private interfaceOpen(): boolean {
    if (document.body.classList.contains('menu-open')) return true;
    return ['main-menu', 'graphics-menu', 'backpack', 'book', 'campfire-panel']
      .some((id) => {
        const el = document.getElementById(id);
        return el !== null && !el.classList.contains('hidden');
      });
  }

  private refreshTouchLabels(): void {
    if (this.btnJump) {
      this.btnJump.textContent = this.flying
        ? 'SUBIR' : this.mode === 'swim' ? 'SUBIR' : 'PULAR';
    }
    if (this.btnRun) {
      this.btnRun.textContent = this.flying
        ? 'DESCER' : this.mode === 'swim' ? 'MERGULHAR' : 'CORRER';
      this.btnRun.classList.toggle(
        'active', !this.flying && this.mode === 'land' && this.touchRun,
      );
    }
  }

  /** Liga/desliga o voo criativo; pouso é desligar tocando o chão. */
  private setFlying(on: boolean, landed = false): void {
    if (this.flying === on) return;
    this.flying = on;
    this.jumpQueued = false;
    this.touchUp = false;
    this.touchDown = false;
    if (on) {
      this.grounded = false;
      this.exitBlend = false;
      this.flightVelocityY = Math.max(this.flightVelocityY, 1.6);
      this.velocityY = 0;
      this.swimVelocityY = 0;
    } else {
      this.flightVelocityY = 0;
      this.velocityY = 0;
      this.grounded = landed;
    }
    this.refreshTouchLabels();
    this.onFlightChange?.(landed ? 'pouso' : on ? 'ligar' : 'desligar');
  }

  /**
   * Um toque no espaço/PULAR. No criativo, o segundo toque rápido
   * alterna o voo; toque simples continua sendo pulo (ou subir,
   * já voando/nadando). Devolve true se alternou o voo.
   */
  private spaceTap(nowMs: number): boolean {
    if (!CREATIVE_MODE || this.boatMode || this.interfaceOpen()) return false;
    const double = isDoubleTap(this.lastSpaceTapAt, nowMs);
    this.lastSpaceTapAt = double ? 0 : nowMs;
    if (!double) return false;
    this.setFlying(!this.flying);
    return true;
  }

  constructor(
    private camera: THREE.PerspectiveCamera,
    private canvas: HTMLElement,
    private colliders: readonly CircleCollider[] = [],
    /** Plataformas (convés do naufrágio, mesa): altura de apoio em
     *  (x,z) para pés em feetY, ou null. */
    private platformHeightAt: ((x: number, z: number, feetY: number) => number | null) | null = null,
    /** Colisores que mudam com o mundo (naufrágio colhido, mesas). */
    private dynamicColliders: (() => CircleCollider[]) | null = null,
    /** Resistência de arbusto/tufo: fator de velocidade em (x,z,pés). */
    private brushSlowFactorAt: ((x: number, z: number, feetY: number) => number) | null = null,
    /** Chão com buracos cavados (Camada 4); sem ele, terreno puro. */
    private groundHeightAt: ((x: number, z: number) => number) | null = null,
  ) {
    const { spawn, eyeHeight } = CONFIG.player;
    this.position.set(spawn.x, this.groundAt(spawn.x, spawn.z) + eyeHeight, spawn.z);
    this.yaw = 0; // câmera olha para -Z por padrão: da praia sul para a ilha
    this.bindKeyboard();
    this.bindMouse();
    this.bindTouch();
    this.applyCamera();
  }

  private groundAt(x: number, z: number): number {
    return this.groundHeightAt ? this.groundHeightAt(x, z) : groundHeight(x, z);
  }

  private markInteracted(): void {
    if (!this.interacted) {
      this.interacted = true;
      this.onFirstInteract?.();
    }
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        // Duplo toque rápido alterna o voo criativo; toque
        // simples pula (segurar voando sobe, pelo keys abaixo).
        if (!e.repeat && !this.spaceTap(performance.now())
          && !this.flying) {
          this.jumpQueued = true;
        }
        e.preventDefault();
      }
      this.keys.add(e.code);
      this.markInteracted();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private look(dx: number, dy: number): void {
    this.yaw -= dx * 0.0023;
    if (this.vehicleCameraActive) {
      // Orbitar em torno do veículo: nem por baixo d'água nem
      // de cabeça para baixo; gesto real cancela a centralização
      // e reinicia a espera (v25).
      this.pitch = clamp(this.pitch - dy * 0.0023, -1.05, 0.4);
      if (Math.hypot(dx, dy) > 0.75) {
        this.vehicleCameraState = noteVehicleCameraOrbit(
          this.vehicleCameraState,
        );
      }
    } else {
      this.pitch = clamp(this.pitch - dy * 0.0023, -1.45, 1.45);
    }
  }

  private bindMouse(): void {
    this.canvas.addEventListener('click', () => {
      this.markInteracted();
      // Arrastar para orbitar o veículo (v25) não trava o
      // cursor no leme do motor/navio: alavanca/timão são
      // com o mouse livre.
      if (!this.pointerLockBlocked) this.lockPointer();
    });

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.canvas) {
        this.look(e.movementX, e.movementY);
      }
    });

    // Arrastar para olhar (funciona sem pointer lock).
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging || document.pointerLockElement === this.canvas) return;
      this.look(e.clientX - lastX, e.clientY - lastY);
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('pointerup', () => {
      dragging = false;
    });
  }

  private bindTouch(): void {
    if (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) {
      document.body.classList.add('touch');
    }

    const joystick = document.getElementById('joystick');
    const knob = document.getElementById('joystick-knob');
    const btnJump = document.getElementById('btn-jump');
    const btnRun = document.getElementById('btn-run');
    if (!joystick || !knob || !btnJump || !btnRun) return;
    this.btnJump = btnJump;
    this.btnRun = btnRun;

    let joyTouchId: number | null = null;
    const joyCenter = () => {
      const r = joystick.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, radius: r.width / 2 };
    };

    joystick.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.markInteracted();
      joyTouchId = e.changedTouches[0].identifier;
    }, { passive: false });

    // Olhar: arrastar fora do joystick e dos botões.
    let lookTouchId: number | null = null;
    let lookLast = { x: 0, y: 0 };
    this.canvas.addEventListener('touchstart', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (lookTouchId === null) {
          lookTouchId = t.identifier;
          lookLast = { x: t.clientX, y: t.clientY };
          this.markInteracted();
        }
      }
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === joyTouchId) {
          const c = joyCenter();
          let dx = (t.clientX - c.x) / c.radius;
          let dy = (t.clientY - c.y) / c.radius;
          const len = Math.hypot(dx, dy);
          if (len > 1) {
            dx /= len;
            dy /= len;
          }
          this.joyVector = { x: dx, y: dy };
          knob.style.transform = `translate(calc(-50% + ${dx * 34}px), calc(-50% + ${dy * 34}px))`;
        } else if (t.identifier === lookTouchId) {
          this.look((t.clientX - lookLast.x) * 1.6, (t.clientY - lookLast.y) * 1.6);
          lookLast = { x: t.clientX, y: t.clientY };
        }
      }
    }, { passive: true });

    const endTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === joyTouchId) {
          joyTouchId = null;
          this.joyVector = { x: 0, y: 0 };
          knob.style.transform = 'translate(-50%, -50%)';
        }
        if (t.identifier === lookTouchId) lookTouchId = null;
      }
    };
    window.addEventListener('touchend', endTouch);
    window.addEventListener('touchcancel', endTouch);

    // Botões com função dupla: em terra PULAR/CORRER; nadando, segurar
    // SUBIR/MERGULHAR. Os rótulos trocam em setMode().
    btnJump.addEventListener('touchstart', (e) => {
      e.preventDefault();
      // Duplo toque rápido no PULAR também alterna o voo.
      const toggled = this.spaceTap(performance.now());
      if (this.flying || this.swimming) this.touchUp = true;
      else if (!toggled) this.jumpQueued = true;
      btnJump.classList.add('active');
      this.markInteracted();
    }, { passive: false });
    const endJump = () => {
      this.touchUp = false;
      btnJump.classList.remove('active');
    };
    btnJump.addEventListener('touchend', endJump);
    btnJump.addEventListener('touchcancel', endJump);

    btnRun.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.flying || this.swimming) {
        this.touchDown = true;
        btnRun.classList.add('active');
      } else {
        this.touchRun = !this.touchRun;
        btnRun.classList.toggle('active', this.touchRun);
      }
      this.markInteracted();
    }, { passive: false });
    const endRun = () => {
      if (this.flying || this.swimming) {
        this.touchDown = false;
        btnRun.classList.remove('active');
      }
    };
    btnRun.addEventListener('touchend', endRun);
    btnRun.addEventListener('touchcancel', endRun);
  }

  /**
   * Push-out circular no plano XZ contra troncos e pedras grandes.
   * Projetar para fora do círculo preserva o movimento tangencial,
   * então o jogador desliza ao redor em vez de travar.
   */
  private resolveCollisions(): void {
    const feetY = this.position.y - CONFIG.player.eyeHeight;
    // Grade espacial (v25): colisores fixos só da vizinhança;
    // dinâmicos são poucos e entram inteiros.
    const near: CircleCollider[] = [];
    cachedGrid(this.colliders).forEachNear(
      this.position.x, this.position.z, 6, (c) => near.push(c),
    );
    const all = this.dynamicColliders
      ? [...near, ...this.dynamicColliders()]
      : near;
    // Apoio sob os pés (preguiçoso: só calcula se algum colisor
    // for empurrar): pousando sobre convés/mesa/pedra, o topo
    // do próprio apoio não expulsa para o lado no quadro em
    // que os pés penetram um pouco antes do pouso assentar —
    // voando no criativo para o navio era expulso assim (v4).
    let supportCache: number | null | undefined;
    for (const c of all) {
      if (c.animalOnly) continue;
      // Parede com topo (casco/mesa/pedra): em cima da plataforma
      // não empurra — dá para pousar e ficar sobre a pedra.
      if (c.topY !== undefined && feetY >= c.topY - 0.02) continue;
      // Parapeito alto (torre, v5): só empurra quem já subiu até
      // ele — no chão, embaixo da torre, não é parede invisível.
      // Altura do corpo inteiro (olho a 1,7 m, cabeça um pouco
      // acima), não só o tronco usado na copa abaixo.
      if (c.bottomY !== undefined && feetY + 1.82 <= c.bottomY) continue;
      // Copa esférica: raio efetivo conforme a altura do tronco do
      // corpo (não a cabeça — passar sob a copa roçando não é parede;
      // pular/subir pedra para dentro dela colide).
      const radius = colliderRadiusAt(c, feetY, 1.15);
      if (radius <= 0) continue;
      const dx = this.position.x - c.x;
      const dz = this.position.z - c.z;
      const minDist = radius + PLAYER_RADIUS;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minDist * minDist) continue;
      if (c.topY !== undefined && feetY >= c.topY - 0.35) {
        if (supportCache === undefined) {
          supportCache = this.platformHeightAt?.(
            this.position.x, this.position.z, feetY,
          ) ?? null;
        }
        // O apoio é o topo deste colisor: é pouso, não parede.
        // Obstáculo sobre o convés (cabine/mastro) tem topo bem
        // acima do apoio e continua empurrando.
        if (supportCache !== null && supportCache >= c.topY - 0.05) {
          continue;
        }
      }
      const dist = Math.sqrt(distSq);
      if (dist < 1e-6) {
        this.position.x = c.x + minDist;
        continue;
      }
      this.position.x = c.x + (dx / dist) * minDist;
      this.position.z = c.z + (dz / dist) * minDist;
    }
  }

  /** Troca de modo: rótulos dos botões mobile acompanham a função. */
  private setMode(mode: 'land' | 'swim'): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.touchUp = false;
    this.touchDown = false;
    this.refreshTouchLabels();
    if (mode === 'swim') {
      this.grounded = false;
      this.velocityY = 0;
      this.swimVelocityY = 0;
      this.exitBlend = false;
    }
  }

  /**
   * Voo criativo: horizontal pelo olhar, Espaço sobe, Ctrl/C
   * desce, Shift acelera (horizontal e vertical). Sem gravidade,
   * corrente, cansaço ou fraqueza; colisão continua valendo na
   * altura do corpo. Descer até o apoio pousa e volta ao normal
   * (terra ou nado, conforme o lugar); teto alto de teste e o
   * mesmo limite do mar fora da rota entre as ilhas.
   */
  private updateCreativeFlight(
    dt: number, inputX: number, inputZ: number, running: boolean,
  ): void {
    const cfg = CONFIG.player;
    const fast = running
      || Math.hypot(this.joyVector.x, this.joyVector.y) > 0.95;
    const speed = creativeFlightSpeed(fast);
    const inputLen = Math.hypot(inputX, inputZ);
    if (inputLen > 0.01) {
      const nx = inputX / Math.max(1, inputLen);
      const nz = inputZ / Math.max(1, inputLen);
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      this.position.x += (nx * cos + nz * sin) * speed * dt;
      this.position.z += (-nx * sin + nz * cos) * speed * dt;
    }
    const up = this.keys.has('Space') || this.touchUp;
    const down = this.keys.has('ControlLeft')
      || this.keys.has('ControlRight') || this.keys.has('KeyC')
      || this.touchDown;
    const targetVy = creativeFlightVerticalVelocity(up, down, fast);
    this.flightVelocityY = lerp(
      this.flightVelocityY, targetVy, 1 - Math.exp(-8 * dt),
    );
    this.position.y += this.flightVelocityY * dt;
    // Fora da rota, o mar aberto acaba no mesmo limite do barco;
    // no canal, voar cruza para a outra ilha como navegar/nadar.
    const dist = Math.hypot(this.position.x, this.position.z);
    const route = seaCurrentAt(
      ACTIVE_ISLAND, this.position.x, this.position.z,
    ).route;
    const limit = SEA_LIMIT_RADIUS + 15;
    if (dist > limit && route < 0.5) {
      const s = limit / dist;
      this.position.x *= s;
      this.position.z *= s;
    }
    this.resolveCollisions();
    const ground = this.groundAt(this.position.x, this.position.z);
    const feetY = this.position.y - cfg.eyeHeight;
    const platform = this.platformHeightAt?.(
      this.position.x, this.position.z, feetY,
    ) ?? null;
    const support = platform !== null
      ? Math.max(ground, platform) : ground;
    // Água funda: pousar é entrar no nado na superfície.
    const floorY = -ground > cfg.swimDepth && platform === null
      ? cfg.swimEyeHeight
      : support + cfg.eyeHeight;
    this.position.y = Math.min(this.position.y, ground + 180);
    if (this.position.y <= floorY + 0.02) {
      this.position.y = floorY;
      if (down || targetVy < -0.5) {
        const inDeepWater = -ground > cfg.swimDepth && platform === null;
        this.setMode(inDeepWater ? 'swim' : 'land');
        this.setFlying(false, true);
      }
    }
    this.swimFatigue = clamp(this.swimFatigue - dt / 18, 0, 1);
    const subTarget = smoothstep(0.08, -0.3, this.position.y);
    this.submersion = lerp(
      this.submersion, subTarget, 1 - Math.exp(-8 * dt),
    );
    this.applyCamera();
  }

  /**
   * Subpassos curtos (v6): correndo a 8 m/s com quadro de
   * 50 ms o passo era 0,40 m e pulava o apoio da escada da
   * torre — atravessava correndo. Fatiar o quadro em passos
   * de no máximo ~0,14 m faz colisão/apoio valerem em
   * qualquer velocidade e qualquer taxa de quadros.
   */
  update(dt: number): void {
    // Voando também fatia (v4): descer a 8–16 m/s num quadro
    // só penetrava o convés do navio além da janela de pouso
    // e o casco expulsava para o lado; passo de ~0,14 m na
    // velocidade máxima do voo (turbo 22 m/s) pousa limpo.
    const maxStepDt = this.flying
      ? 0.14 / 22
      : 0.14 / CONFIG.player.runSpeed;
    if (!this.boatMode && dt > maxStepDt) {
      const steps = Math.ceil(dt / maxStepDt);
      const subDt = dt / steps;
      for (let i = 0; i < steps; i++) this.updateStep(subDt);
      return;
    }
    this.updateStep(dt);
  }

  private updateStep(dt: number): void {
    this.tremorTime += dt;
    // Zoom da terceira pessoa assenta suave no scroll (v25).
    this.thirdPersonZoomShown += (this.thirdPersonZoom
      - this.thirdPersonZoomShown) * (1 - Math.exp(-dt * 10));
    if (this.boatMode) {
      this.flying = false;
      this.flightVelocityY = 0;
      // No barco quem posiciona o corpo é o casco (resources);
      // o jogador só olha ao redor.
      this.submersion = lerp(this.submersion, 0, 1 - Math.exp(-8 * dt));
      this.applyCamera();
      return;
    }
    const cfg = CONFIG.player;
    const ground = this.groundAt(this.position.x, this.position.z);
    const depth = -ground; // nível do mar = 0

    // Transições de modo. Entrar no nado exige água funda e olho já baixo
    // (pulando de uma pedra, cai na água primeiro). Sair é pela rampa:
    // quando o fundo sobe, volta a vadear/andando sem salto de câmera.
    if (this.deckMode && this.mode !== 'land') {
      // Saiu do leme para o convés: é chão de madeira, não
      // nado — mesmo tendo embarcado nadando.
      this.setMode('land');
      this.grounded = true;
      this.velocityY = 0;
      this.swimVelocityY = 0;
    } else if (!this.flying && !this.deckMode && this.mode === 'land' && depth > cfg.swimDepth && this.position.y <= cfg.swimEyeHeight + 0.3) {
      this.setMode('swim');
    } else if (!this.flying && !this.deckMode && this.mode === 'swim' && depth < cfg.swimDepth - 0.25) {
      this.setMode('land');
      this.exitBlend = true;
      this.grounded = true;
      this.velocityY = 0;
    }

    // Vetor de movimento desejado (teclado + joystick).
    let inputX = 0;
    let inputZ = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;
    inputX += this.joyVector.x;
    inputZ += this.joyVector.y;

    const inputLen = Math.hypot(inputX, inputZ);
    const joyLen = Math.hypot(this.joyVector.x, this.joyVector.y);
    const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchRun;

    if (this.flying) {
      this.updateCreativeFlight(dt, inputX, inputZ, running);
      return;
    }

    let speed: number;
    if (this.mode === 'swim') {
      // Correr vira nado rápido; no celular, joystick no talo também.
      // Cansaço de mar aberto tira até 22%, nunca a ponto de a
      // corrente anular o nado (2,6 × 0,78 ≈ 2,0 > teto de 1,7).
      speed = (running || joyLen > 0.95 ? cfg.swimFastSpeed : cfg.swimSpeed)
        * (1 - 0.22 * this.swimFatigue);
    } else if (depth > 0 && !this.deckMode) {
      // Vadear: a água segura o corpo, mais fundo = mais lento.
      // No convés o fundo é o mar sob o casco: não segura.
      const wadeFactor = lerp(1, 0.45, clamp(depth / cfg.swimDepth, 0, 1));
      speed = (running ? cfg.runSpeed : cfg.walkSpeed) * wadeFactor;
    } else {
      speed = running ? cfg.runSpeed : cfg.walkSpeed;
    }
    // Fraqueza (fome/sede/doença): passo mais curto em qualquer meio.
    speed *= Math.max(0.5, Math.min(1, this.survivalSpeedFactor));
    // Arbusto/tufo: atravessar é um pouco difícil — resistência que
    // desacelera andando e correndo, sem bloquear nem prender; sair
    // restaura a velocidade (o fator volta a 1 fora da zona).
    if (this.mode === 'land' && !this.deckMode && this.brushSlowFactorAt) {
      speed *= this.brushSlowFactorAt(
        this.position.x,
        this.position.z,
        this.position.y - cfg.eyeHeight,
      );
    }

    if (inputLen > 0.01) {
      const nx = inputX / Math.max(1, inputLen);
      const nz = inputZ / Math.max(1, inputLen);
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      // Frente da câmera no plano XZ (yaw = 0 olha para -Z).
      const moveX = (nx * cos + nz * sin) * speed * dt;
      const moveZ = (-nx * sin + nz * cos) * speed * dt;
      // Parede escavada não é rampa: subir encosta mais íngreme
      // que a do terreno natural vira escalada lenta na terra
      // solta (dá para sair do fosso, mas não andando normal).
      let factor = 1;
      if (this.mode === 'land' && !this.deckMode && this.grounded) {
        const rise = this.groundAt(
          this.position.x + moveX, this.position.z + moveZ,
        ) - ground;
        const run = Math.hypot(moveX, moveZ);
        if (run > 0 && rise / run > 1.05) factor = 0.16;
      }
      this.position.x += moveX * factor;
      this.position.z += moveZ * factor;
    }

    // Corrente do mar aberto por rota (v15, world.ts): no canal
    // entre as ilhas é contrária moderada e nadar cruza; fora da
    // rota empurra de volta com teto abaixo do nado cansado. A
    // antiga corrente radial chegava a 3,2 m/s contra 2,6 de nado
    // e prendia o jogador no ponto de equilíbrio, antes do meio
    // do caminho — esse ponto não existe mais.
    const distFromCenter = Math.hypot(this.position.x, this.position.z);
    if (!this.deckMode && (this.mode === 'swim' || depth > 0.3)) {
      // Corrente só em quem está na água: parado no convés, ela
      // empurrava o corpo sobre o barco em movimento e o
      // jogador deslizava até cair sem se mover (v7).
      const current = seaCurrentAt(
        ACTIVE_ISLAND, this.position.x, this.position.z,
      );
      this.position.x += current.x * dt;
      this.position.z += current.z * dt;
      // Limite do mar fora da rota, o mesmo do barco: desliza ao
      // redor dele (o tangencial continua), nunca parede seca.
      const distNow = Math.hypot(this.position.x, this.position.z);
      if (distNow > SEA_LIMIT_RADIUS && current.route < 0.5) {
        const s = SEA_LIMIT_RADIUS / distNow;
        this.position.x *= s;
        this.position.z *= s;
      }
    }
    // Cansaço: sobe nadando em mar aberto, desce descansando,
    // perto da costa ou em terra.
    if (this.mode === 'swim' && distFromCenter > 115 && inputLen > 0.1) {
      this.swimFatigue = clamp(this.swimFatigue + dt / 75, 0, 1);
    } else {
      this.swimFatigue = clamp(this.swimFatigue - dt / 18, 0, 1);
    }

    this.resolveCollisions();

    const newGround = this.groundAt(this.position.x, this.position.z);
    // Apoio: terreno ou plataforma (convés/rampa/mesa) alcançável.
    const feetY = this.position.y - cfg.eyeHeight;
    const platform = this.platformHeightAt?.(this.position.x, this.position.z, feetY) ?? null;
    const support = platform !== null ? Math.max(newGround, platform) : newGround;
    const floorY = support + cfg.eyeHeight;

    if (this.mode === 'swim') {
      this.jumpQueued = false;
      // Vertical do nado: Espaço/SUBIR sobe, Ctrl/C/MERGULHAR desce,
      // olhar para baixo (ou para cima) e avançar também mergulha/sobe.
      let targetVy = 0;
      if (this.keys.has('Space') || this.touchUp) targetVy += cfg.diveSpeed;
      if (this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyC') || this.touchDown) {
        targetVy -= cfg.diveSpeed;
      }
      const forwardInput = clamp(-inputZ, -1, 1);
      if (forwardInput > 0.1 && (this.position.y < cfg.swimEyeHeight + 0.05 || this.pitch < -0.12)) {
        targetVy += Math.sin(this.pitch) * speed * forwardInput;
      }
      // Boiar: sem comando, o corpo volta devagar para a superfície.
      if (targetVy === 0 && this.position.y < cfg.swimEyeHeight) {
        targetVy = Math.min((cfg.swimEyeHeight - this.position.y) * 1.6, 0.9);
      }
      this.swimVelocityY = lerp(this.swimVelocityY, targetVy, 1 - Math.exp(-6 * dt));
      this.position.y += this.swimVelocityY * dt;
      // Teto = superfície (olho a swimEyeHeight); piso = fundo do mar.
      this.position.y = clamp(this.position.y, newGround + 0.45, cfg.swimEyeHeight);
      this.bobPhase += dt * (inputLen > 0.1 ? 2.4 : 1.3);
    } else {
      // Gravidade, pulo e chão (terra e vau). No vau raso ainda dá para pular.
      if (this.jumpQueued && this.grounded) {
        this.velocityY = cfg.jumpSpeed;
        this.grounded = false;
        this.exitBlend = false;
      }
      this.jumpQueued = false;

      this.velocityY -= cfg.gravity * dt;
      this.position.y += this.velocityY * dt;
      if (this.position.y <= floorY) {
        if (this.exitBlend && floorY - this.position.y > 0.02) {
          // Saindo do nado pela praia: o olho sobe suave até a altura normal.
          this.position.y = lerp(this.position.y, floorY, 1 - Math.exp(-5 * dt));
        } else {
          this.position.y = floorY;
          this.exitBlend = false;
        }
        this.velocityY = 0;
        this.grounded = true;
      } else {
        // Subindo rampa: acompanha o chão sem flutuar nem afundar.
        if (this.grounded && this.position.y < floorY + 0.6) {
          this.position.y = floorY;
          this.velocityY = 0;
        } else if (this.position.y > floorY + 0.05) {
          this.grounded = false;
        }
      }
      // Caindo em água funda: a superfície segura o olho e o nado assume
      // na próxima transição (posição já está na altura de nadar).
      if (!this.deckMode && !this.grounded && -newGround > cfg.swimDepth && this.position.y < cfg.swimEyeHeight) {
        this.position.y = cfg.swimEyeHeight;
        this.velocityY = 0;
      }
    }

    // Submersão suavizada para névoa/cor debaixo d'água.
    const subTarget = smoothstep(0.08, -0.3, this.position.y);
    this.submersion = lerp(this.submersion, subTarget, 1 - Math.exp(-8 * dt));

    this.applyCamera();
  }

  /**
   * Reassenta a câmera na posição atual: quem move o jogador
   * depois do update (bicho carregando no dorso, v11) chama
   * isto para a vista acompanhar no mesmo quadro, sem atraso.
   */
  syncCamera(): void {
    this.applyCamera();
  }

  /**
   * Ponto bloqueia a câmera? Parede (colisor com faixa vertical),
   * chão/plataforma acima do ponto e teto de plataforma: o recuo
   * para antes, nunca atravessa. Água não bloqueia (nadar olhando
   * para cima põe a câmera submersa, como o olho).
   */
  private cameraBlocked(x: number, y: number, z: number): boolean {
    const ground = this.groundAt(x, z);
    if (y < ground + 0.22) return true;
    const platform = this.platformHeightAt?.(x, z, y - 0.4) ?? null;
    if (platform !== null && y < platform + 0.18
      && platform > ground + 0.3) return true;
    const near: CircleCollider[] = [];
    cachedGrid(this.colliders).forEachNear(x, z, 3, (c) => near.push(c));
    const all = this.dynamicColliders
      ? [...near, ...this.dynamicColliders()] : near;
    for (const c of all) {
      if (c.animalOnly || c.radius <= 0) continue;
      if (c.topY !== undefined && y > c.topY + 0.1) continue;
      if (c.bottomY !== undefined && y < c.bottomY - 0.1) continue;
      const radius = colliderRadiusAt(c, y - 0.4, 0.8);
      if (radius <= 0) continue;
      if (Math.hypot(x - c.x, z - c.z) < radius + 0.18) return true;
    }
    return false;
  }

  private applyCamera(): void {
    this.camera.position.copy(this.position);
    if (this.vehicleCameraActive && this.vehicleCameraPose) {
      // Câmera do veículo (v25): orbita o centro da embarcação
      // à distância do zoom, olhando para ela; o corpo no leme
      // continua encarando a proa (resources), não a órbita.
      const pose = this.vehicleCameraPose;
      const dist = this.vehicleZoomShown > 0
        ? this.vehicleZoomShown : pose.baseDistance;
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      const cp = Math.cos(this.pitch);
      const targetY = pose.y + pose.targetHeight;
      this.camera.position.set(
        pose.x + sin * cp * dist,
        targetY - Math.sin(this.pitch) * dist,
        pose.z + cos * cp * dist,
      );
      // Nem debaixo d'água nem dentro da terra/píer: o piso da
      // órbita é a superfície; o próprio casco não bloqueia,
      // senão mastro/cabine prenderiam a câmera no centro.
      const floor = Math.max(
        0.35,
        this.groundAt(this.camera.position.x, this.camera.position.z)
          + 0.25,
      );
      if (this.camera.position.y < floor) {
        this.camera.position.y = floor;
      }
      this.cameraDistance = dist;
    } else if (this.thirdPerson && !this.boatMode) {
      // Recuo sobre o ombro direito, paralelo ao olhar: corpo
      // fora do centro, mira idêntica à primeira pessoa.
      // Distância é o zoom do scroll (v25).
      const dist = this.thirdPersonZoomShown;
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      const cp = Math.cos(this.pitch);
      const forward = {
        x: -sin * cp, y: Math.sin(this.pitch), z: -cos * cp,
      };
      const right = { x: cos, z: -sin };
      const shoulder = Math.min(0.55, dist * 0.13);
      const desired = {
        x: this.position.x - forward.x * dist + right.x * shoulder,
        y: this.position.y - forward.y * dist + 0.35,
        z: this.position.z - forward.z * dist + right.z * shoulder,
      };
      const fraction = cameraRetreatFraction(
        this.position, desired,
        (x, y, z) => this.cameraBlocked(x, y, z),
      );
      const target = dist * fraction;
      // dt nominal: applyCamera roda todo quadro; suavizar aqui
      // evita salto ao encostar/sair da parede.
      this.cameraDistance = smoothCameraDistance(
        this.cameraDistance, target, 1 / 60,
      );
      const t = dist > 0 ? this.cameraDistance / dist : 0;
      this.camera.position.set(
        this.position.x + (desired.x - this.position.x) * t,
        this.position.y + (desired.y - this.position.y) * t,
        this.position.z + (desired.z - this.position.z) * t,
      );
      // Chão nunca corta a câmera, mesmo com recuo mínimo.
      const floor = this.groundAt(
        this.camera.position.x, this.camera.position.z,
      );
      if (this.camera.position.y < floor + 0.22
        && floor > -0.4) {
        this.camera.position.y = floor + 0.22;
      }
    } else {
      this.cameraDistance = 0;
    }
    let roll = 0;
    if (this.mode === 'swim' && this.submersion < 0.6) {
      // Balanço leve de onda na superfície (some ao submergir).
      const amp = 0.055 * (1 - this.submersion / 0.6);
      this.camera.position.y += Math.sin(this.bobPhase) * amp;
      roll = Math.sin(this.bobPhase * 0.7) * 0.012;
    }
    this.camera.rotation.order = 'YXZ';
    // Tremor de mira da fraqueza: duas frequências desencontradas,
    // amplitude pequena — a mão acompanha por ser filha da câmera,
    // então a pose inicial/final configurada não se deforma.
    const tremor = Math.max(0, Math.min(0.02, this.survivalAimTremor));
    const tremorYaw = tremor * (
      Math.sin(this.tremorTime * 7.3) * 0.65
      + Math.sin(this.tremorTime * 11.7 + 1.3) * 0.35);
    const tremorPitch = tremor * (
      Math.cos(this.tremorTime * 8.9 + 0.6) * 0.65
      + Math.sin(this.tremorTime * 13.1) * 0.35);
    this.camera.rotation.y = this.yaw + tremorYaw;
    this.camera.rotation.x = this.pitch + tremorPitch;
    this.camera.rotation.z = roll;
  }
}
