param([int]$ProcessId)
$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public class TestFrame {
[DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hwnd, int nIndex);
[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hwnd,IntPtr after,int x,int y,int w,int h,uint flags);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd,out Rect r);
[DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hwnd,out Rect r);
[DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(Point p);
[DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
public struct Point { public int x,y; }
public struct Rect { public int x,y,x2,y2; }
}
'@
$h=(Get-Process -Id $ProcessId).MainWindowHandle
if ($h -eq 0){throw 'No window'}
if (([TestFrame]::GetWindowLong($h,-20) -band 8) -eq 0){throw 'Not topmost'}
$r=New-Object TestFrame+Rect
$client=New-Object TestFrame+Rect
$null=[TestFrame]::GetWindowRect($h,[ref]$r)
# Tao retains WS_CAPTION for native resizing. Compare the actual frame instead.
$null=[TestFrame]::GetClientRect($h,[ref]$client)
if ($r.y2-$r.y -ne $client.y2) {throw "Unexpected title bar height: $($r.y2-$r.y-$client.y2)"}
if(![TestFrame]::SetWindowPos($h,[IntPtr]::Zero,66,88,$r.x2-$r.x+37,$r.y2-$r.y+65,20)){throw 'Cannot resize'}
Start-Sleep -Milliseconds 300
$null=[TestFrame]::GetWindowRect($h,[ref]$r)
if($r.x -ne 66 -or $r.y -ne 88){throw 'Not moved'}
Write-Output "OK Win32: topmost, no caption, moved and resized"

# Query the native click target over a blank test window without touching the user's mouse.
Add-Type -AssemblyName System.Windows.Forms
$under = [System.Windows.Forms.Form]::new()
try {
  $under.FormBorderStyle = 'None'
  $under.ShowInTaskbar = $false
  $under.Show()
  $w = $r.x2 - $r.x
  $height = $r.y2 - $r.y
  if (![TestFrame]::SetWindowPos($under.Handle,$h,$r.x,$r.y,$w,$height,16)) { throw 'Cannot position test window' }
  [System.Windows.Forms.Application]::DoEvents()
  function Assert-ClickTarget([double]$x,[double]$y,[IntPtr]$target,[string]$label) {
    $point = New-Object TestFrame+Point
    $point.x = $r.x + [int]($x*$w)
    $point.y = $r.y + [int]($y*$height)
    $hit = [TestFrame]::GetAncestor([TestFrame]::WindowFromPoint($point),2)
    if ($hit -ne $target) { throw "Wrong click target at $label" }
  }
  Assert-ClickTarget .5 .53 $under.Handle 'transparent gap'
  Assert-ClickTarget .001 .001 $under.Handle 'transparent margin'
  Assert-ClickTarget .15 .05 $h 'drag handle'
  Assert-ClickTarget .15 .16 $h 'message'
  Assert-ClickTarget .3 .81 $h 'composer'
  Assert-ClickTarget .96 .95 $h 'resize grip'
  Write-Output 'OK Win32: background passes through, messages and controls stay interactive'
} finally {
  $under.Dispose()
}
