# Export every part of a parametric OpenSCAD model in parallel, named "<name> v<N>.stl".
#   .\export_parts.ps1 -Scad station.scad -Version 14 -Parts @{0='base';1='lid';5='drawer left'} [-OutDir out]
# The model selects parts with an integer `part` variable (PowerShell mangles quoted -D strings).
param(
    [Parameter(Mandatory)] [string] $Scad,
    [Parameter(Mandatory)] [string] $Version,
    [Parameter(Mandatory)] [hashtable] $Parts,
    [string] $OutDir = 'out'
)
$o = 'C:\Program Files\OpenSCAD (Nightly)\openscad.com'
$dir = Split-Path (Resolve-Path $Scad).Path -Parent
if (-not [IO.Path]::IsPathRooted($OutDir)) { $OutDir = Join-Path $dir $OutDir }
New-Item -ItemType Directory -Force $OutDir | Out-Null
$jobs = foreach ($k in $Parts.Keys) {
    Start-Job -ArgumentList $o, $k, $Parts[$k], $dir, (Split-Path $Scad -Leaf), $OutDir, $Version -ScriptBlock {
        param($o, $k, $n, $d, $f, $out, $v)
        Set-Location $d
        & $o --backend=manifold -D "part=$k" --export-format=binstl -o "$out\$n v$v.stl" $f 2>&1 | Select-Object -Last 1
        "$n v$v.stl"
    }
}
$jobs | Wait-Job | Receive-Job
