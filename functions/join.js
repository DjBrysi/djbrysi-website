// Keep the invitation artwork on the same Access path as the public page.
export async function onRequest(context) {
  const url = new URL(context.request.url);
  const card = url.searchParams.get('asset') === 'club-card-v2';
  if (!card && url.searchParams.get('asset') !== 'logo') return context.next();
  if (!['GET', 'HEAD'].includes(context.request.method)) return new Response(null, {status:405});
  const logo = await context.env.ASSETS.fetch(new URL(card ? '/club-brysi-card.b64' : '/brysi-logo.png',url).href);
  if (!logo.ok || (!card && !logo.headers.get('content-type')?.startsWith('image/png'))) {
    return new Response(null, {status:404});
  }
  return new Response(context.request.method === 'HEAD' ? null : card ? Uint8Array.from(atob(await logo.text()), ch => ch.charCodeAt(0)) : logo.body, {
    headers: {'Content-Type':card ? 'image/jpeg' : 'image/png','Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}
  });
}
