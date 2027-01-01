// Local, intercepted fixture only: no actual Turnstile challenge or production POST.
const turnstileScript = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
export async function mockTurnstile(page) {
  const requests = []
  await page.route(turnstileScript, route => {
    requests.push(route.request().url())
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: `
      let generation=0; const widgets = new Map();
      window.turnstile = {
        render(container, options) {
          const id='widget-'+(++generation); widgets.set(id, {container, options});
          window.fixtureWidget = options;
          const button=document.createElement('button'); button.type='button';
          button.textContent='Complete fixture security check';
          button.onclick=()=>options.callback('fixture-token-'+generation);
          container.append(button); return id;
        },
        remove(id) { const item=widgets.get(id); if(item) item.container.replaceChildren(); widgets.delete(id); }
      };
    ` })
  })
  return requests
}
