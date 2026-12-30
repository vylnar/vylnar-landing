import { turnstileAction, turnstileOrigin, turnstileSitekey } from './subscription-config.ts'

export interface TurnstileWidget {
  render(container: HTMLElement, options: {
    sitekey: string; action: string; theme: 'light' | 'dark'; size: 'normal' | 'compact';
    'response-field': boolean; callback: (token: string) => void;
    'error-callback': () => boolean; 'expired-callback': () => void;
    'timeout-callback': () => void; 'unsupported-callback': () => void;
  }): string
  remove(id: string): void
}
type TurnstileWindow = Window & { turnstile?: TurnstileWidget }
function readyWidget(win: TurnstileWindow): TurnstileWidget | undefined {
  const api = win.turnstile
  return api && typeof api.render === 'function' && typeof api.remove === 'function' ? api : undefined
}
let loading: Promise<TurnstileWidget> | undefined

// Load the official explicit-render API only after the visitor opens the
// verification dialog. Do not send email/platform/consent to the widget.
export function loadTurnstile(): Promise<TurnstileWidget> {
  const win = window as TurnstileWindow
  const ready = readyWidget(win)
  if (ready) return Promise.resolve(ready)
  if (loading) return loading
  loading = new Promise<TurnstileWidget>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = turnstileOrigin + '/turnstile/v0/api.js?render=explicit'
    script.referrerPolicy = 'no-referrer'
    script.async = true
    const timer = window.setTimeout(() => fail(), 15000)
    function fail() {
      window.clearTimeout(timer)
      script.remove()
      reject(Error('Verification unavailable'))
    }
    script.onload = () => {
      window.clearTimeout(timer)
      const ready = readyWidget(win)
      if (ready) resolve(ready)
      else fail()
    }
    script.onerror = fail
    document.head.append(script)
  }).catch(error => { loading = undefined; throw error })
  return loading
}

/** A dialog generation owns exactly one widget and one single-use token. */
export function verificationSession(container: HTMLElement, onToken: (token: string) => void, onStatus: (message: string) => void, load = loadTurnstile) {
  let generation = 0
  let widget: { api: TurnstileWidget; id: string } | undefined
  function close() {
    generation++
    onToken('')
    if (widget) {
      try { widget.api.remove(widget.id) } catch { /* a failed third-party teardown must not retain a token */ }
      widget = undefined
    }
    container.replaceChildren()
  }
  async function open(theme: 'light' | 'dark') {
    close()
    const current = generation
    onStatus('Loading security check…')
    try {
      const api = await load()
      if (current !== generation) return
      const update = (token: string, status: string) => {
        if (current === generation) { onToken(token); onStatus(status) }
      }
      const expired = () => update('', 'Security check expired. Complete it again or close and retry.')
      const id = api.render(container, {
        sitekey: turnstileSitekey, action: turnstileAction, theme,
        size: container.clientWidth < 320 ? 'compact' : 'normal',
        'response-field': false,
        callback: token => update(token, 'Security check complete.'),
        'error-callback': () => { update('', 'Security check unavailable. Close and try again.'); return true },
        'expired-callback': expired, 'timeout-callback': expired,
        'unsupported-callback': () => update('', 'Security check is not supported in this browser.'),
      })
      if (current === generation) widget = { api, id }
      else api.remove(id)
    } catch {
      if (current === generation) { onToken(''); onStatus('Security check unavailable. Close and try again.') }
    }
  }
  return { open, close }
}
