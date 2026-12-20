declare module 'canvas-confetti' {
  interface ConfettiOptions {
    particleCount?: number
    spread?: number
    startVelocity?: number
    decay?: number
    scalar?: number
    origin?: { x?: number; y?: number }
    zIndex?: number
    [option: string]: unknown
  }

  function confetti(options?: ConfettiOptions): Promise<null> | null

  export default confetti
}
