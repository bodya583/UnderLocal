// Browser regression checks exercise the renderer without loading community map servers.
export const vectorTile =
  /^https:\/\/vector\.openstreetmap\.org\/shortbread_v1\/\d+\/\d+\/\d+\.mvt$/;
export async function mockMap(page) {
  await page.route(vectorTile, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/vnd.mapbox-vector-tile',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: Buffer.alloc(0),
    }),
  );
}
