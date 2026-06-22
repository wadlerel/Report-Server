# Check WSL2 / Docker vhdx locations
$wslBase = "$env:LOCALAPPDATA\Packages"
$vhdxFiles = Get-ChildItem -Path "C:\Users" -Filter "ext4.vhdx" -Recurse -Force -ErrorAction SilentlyContinue
foreach ($f in $vhdxFiles) {
    $gb = [math]::Round($f.Length / 1GB, 2)
    Write-Output "$gb GB  $($f.FullName)"
}

# Also check Docker AppData
$dockerPath = "$env:LOCALAPPDATA\Docker"
if (Test-Path $dockerPath) {
    $dockerFiles = Get-ChildItem -Path $dockerPath -Filter "*.vhdx" -Recurse -Force -ErrorAction SilentlyContinue
    foreach ($f in $dockerFiles) {
        $gb = [math]::Round($f.Length / 1GB, 2)
        Write-Output "$gb GB  $($f.FullName)"
    }
}

# Check top-level C:\ folder sizes (fast: no recursion into system dirs)
$topDirs = @("C:\Users", "C:\Windows", "C:\Program Files", "C:\Program Files (x86)", "C:\ProgramData")
foreach ($dir in $topDirs) {
    if (Test-Path $dir) {
        $s = (Get-ChildItem $dir -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
        $gb = [math]::Round($s / 1GB, 2)
        Write-Output "$gb GB  $dir"
    }
}
