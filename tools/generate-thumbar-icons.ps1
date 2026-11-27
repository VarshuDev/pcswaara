Add-Type -AssemblyName System.Drawing

$assetsDir = Join-Path $PSScriptRoot "..\electron\assets\thumbar"
if (-not (Test-Path $assetsDir)) {
    New-Item -ItemType Directory -Path $assetsDir -Force | Out-Null
}

function Create-Icon($name, [scriptblock]$drawAction) {
    $bmp = New-Object System.Drawing.Bitmap(24, 24, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)
    
    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, 2)
    
    & $drawAction $g $brush $pen
    
    $brush.Dispose()
    $pen.Dispose()
    $g.Dispose()
    
    $outPath = Join-Path $assetsDir "$name.png"
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Output "Created $outPath"
}

# Play (Triangle)
Create-Icon "play" {
    param($g, $brush, $pen)
    $pts = @(
        (New-Object System.Drawing.PointF(7, 5)),
        (New-Object System.Drawing.PointF(19, 12)),
        (New-Object System.Drawing.PointF(7, 19))
    )
    $g.FillPolygon($brush, $pts)
}

# Pause (Two vertical bars)
Create-Icon "pause" {
    param($g, $brush, $pen)
    $g.FillRectangle($brush, 6, 5, 4, 14)
    $g.FillRectangle($brush, 14, 5, 4, 14)
}

# Next (Triangle + Bar)
Create-Icon "next" {
    param($g, $brush, $pen)
    $pts = @(
        (New-Object System.Drawing.PointF(5, 5)),
        (New-Object System.Drawing.PointF(15, 12)),
        (New-Object System.Drawing.PointF(5, 19))
    )
    $g.FillPolygon($brush, $pts)
    $g.FillRectangle($brush, 16, 5, 3, 14)
}

# Prev (Bar + Triangle)
Create-Icon "prev" {
    param($g, $brush, $pen)
    $pts = @(
        (New-Object System.Drawing.PointF(19, 5)),
        (New-Object System.Drawing.PointF(9, 12)),
        (New-Object System.Drawing.PointF(19, 19))
    )
    $g.FillPolygon($brush, $pts)
    $g.FillRectangle($brush, 5, 5, 3, 14)
}
