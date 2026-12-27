# 豁達人生選股系統 — 零依賴內建本機靜態伺服器 (Windows PowerShell .NET HttpListener)
param(
  [int]$Port = 8765
)

$Root = $PSScriptRoot
$Prefix = "http://127.0.0.1:$Port/"

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".mjs"  = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".ico"  = "image/x-icon"
}

$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add($Prefix)
$Listener.Start()
Write-Output "Huoda Stock Screener running at $Prefix (Root: $Root)"

try {
  while ($Listener.IsListening) {
    $Ctx = $Listener.GetContext()
    $Req = $Ctx.Request
    $Res = $Ctx.Response

    $RelPath = [System.Uri]::UnescapeDataString($Req.Url.AbsolutePath).TrimStart("/")
    if ([string]::IsNullOrWhiteSpace($RelPath)) { $RelPath = "index.html" }
    $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $RelPath))

    if (-not $FullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $FullPath -PathType Leaf)) {
      $Res.StatusCode = 404
      $Bytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
      $Res.OutputStream.Write($Bytes, 0, $Bytes.Length)
      $Res.Close()
      continue
    }

    $Ext = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
    $Res.ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
    $Res.Headers.Add("Cache-Control", "no-cache")
    $Data = [System.IO.File]::ReadAllBytes($FullPath)
    $Res.ContentLength64 = $Data.Length
    $Res.OutputStream.Write($Data, 0, $Data.Length)
    $Res.Close()
  }
} finally {
  $Listener.Stop()
}
