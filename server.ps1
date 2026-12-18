# Tiny file server for playing on this computer. Only this computer can reach it.
param([int]$Port = 8080, [switch]$Open, [string]$Root = $PSScriptRoot)
$root = [IO.Path]::GetFullPath($Root)
$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json'; '.png' = 'image/png'; '.svg' = 'image/svg+xml'; '.ico' = 'image/x-icon' }
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
try { $l.Start() } catch { Write-Host "Port $Port is busy. Is the game already running? http://localhost:$Port/"; if ($Open) { Start-Process "http://localhost:$Port/" }; exit 1 }
Write-Host "Evolved: http://localhost:$Port/   (close this window to stop)"
if ($Open) { Start-Process "http://localhost:$Port/" }
while ($l.IsListening) {
  $c = $l.GetContext(); $r = $c.Response
  try {
    $p = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath); if ($p.EndsWith('/')) { $p += 'index.html' }
    $f = [IO.Path]::GetFullPath((Join-Path $root $p.TrimStart('/')))
    $ext = [IO.Path]::GetExtension($f).ToLower()
    if ($f.StartsWith($root + '\') -and $types.ContainsKey($ext) -and [IO.File]::Exists($f)) {
      $b = [IO.File]::ReadAllBytes($f); $r.ContentType = $types[$ext]; $r.Headers.Add('Cache-Control', 'no-store')
    } else { $r.StatusCode = 404; $b = [Text.Encoding]::UTF8.GetBytes('Not found') }
    $r.ContentLength64 = $b.Length; $r.OutputStream.Write($b, 0, $b.Length)
  } catch {} finally { try { $r.Close() } catch {} }
}
