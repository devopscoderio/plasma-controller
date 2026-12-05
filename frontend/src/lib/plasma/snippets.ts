export function curlSnippet(host: string, method: string, path: string, body?: unknown): string {
  const url = `http://${host}${path}`;
  const auth = path === "/health" ? "" : ` \\\n  -H "Authorization: Bearer $PLASMA_TOKEN"`;
  if (method === "GET") return `curl "${url}"${auth}`;
  const json = JSON.stringify(body ?? {});
  return `curl -X POST "${url}"${auth} \\\n  -H "Content-Type: application/json" \\\n  -d '${json.replace(/'/g, "'\\''")}'`;
}

export function powershellSnippet(host: string, method: string, path: string, body?: unknown): string {
  const url = `http://${host}${path}`;
  const headers = path === "/health" ? "" : ` -Headers @{ Authorization = "Bearer $env:PLASMA_TOKEN" }`;
  if (method === "GET") return `Invoke-RestMethod -Uri "${url}"${headers}`;
  const json = JSON.stringify(body ?? {});
  return `Invoke-RestMethod -Method Post -Uri "${url}"${headers} \`\n  -ContentType "application/json" \`\n  -Body '${json.replace(/'/g, "''")}'`;
}
