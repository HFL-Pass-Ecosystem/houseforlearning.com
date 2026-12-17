// Serves /member-home/config.js. Sign-in on the member home now uses our own /api/auth (cookie), so there are no sign-in values to hand out.
// The file stays so the pages that load it keep working.
export default async () => new Response('window.HFL_CONFIG={};', { status: 200, headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' } });
