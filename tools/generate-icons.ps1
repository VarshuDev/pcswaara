Add-Type -AssemblyName System.Drawing

$sourcePath = Join-Path $PSScriptRoot "..\swaara-web\public\icons\icon-1024.png"
$assetsDir = Join-Path $PSScriptRoot "..\electron\assets"

if (-not (Test-Path $assetsDir)) {
    New-Item -ItemType Directory -Path $assetsDir -Force | Out-Null
}

$pngOut = Join-Path $assetsDir "icon.png"
$icoOut = Join-Path $assetsDir "icon.ico"

# Copy high-res PNG
Copy-Item $sourcePath $pngOut -Force

$srcImg = [System.Drawing.Bitmap]::FromFile((Resolve-Path $sourcePath))
$sizes = @(256, 128, 64, 48, 32, 16)
$images = @()

foreach ($sz in $sizes) {
    $bmp = New-Object System.Drawing.Bitmap($sz, $sz, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.DrawImage($srcImg, 0, 0, $sz, $sz)
    $g.Dispose()
    
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $bytes = $ms.ToArray()
    $ms.Dispose()
    $bmp.Dispose()
    
    $images += [PSCustomObject]@{
        Width = $sz
        Height = $sz
        Bytes = $bytes
    }
}
$srcImg.Dispose()

# Build ICO binary format
$fs = [System.IO.FileStream]::new($icoOut, [System.IO.FileMode]::Create)
$bw = New-Object System.IO.BinaryWriter($fs)

# ICONDIR
$bw.Write([uint16]0) # Reserved
$bw.Write([uint16]1) # Type: 1 = ICO
$bw.Write([uint16]$images.Count) # Number of images

$offset = 6 + (16 * $images.Count)
foreach ($img in $images) {
    # ICONDIRENTRY
    $w = if ($img.Width -ge 256) { [byte]0 } else { [byte]$img.Width }
    $h = if ($img.Height -ge 256) { [byte]0 } else { [byte]$img.Height }
    $bw.Write($w)
    $bw.Write($h)
    $bw.Write([byte]0) # Colors (0 = >= 8bpp)
    $bw.Write([byte]0) # Reserved
    $bw.Write([uint16]1) # Color planes
    $bw.Write([uint16]32) # Bits per pixel
    $bw.Write([uint32]$img.Bytes.Length) # Image size in bytes
    $bw.Write([uint32]$offset) # Offset of image data
    $offset += $img.Bytes.Length
}

# Write image data
foreach ($img in $images) {
    $bw.Write($img.Bytes)
}

$bw.Close()
$fs.Close()
Write-Output "Successfully generated $icoOut and $pngOut"
