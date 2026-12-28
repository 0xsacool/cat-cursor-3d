const { spawn } = require('child_process');
const { EventEmitter } = require('events');

/**
 * Lightweight zero-native-build global Windows mouse click & scroll listener.
 * Uses built-in Windows PowerShell + .NET P/Invoke SetWindowsHookEx(WH_MOUSE_LL)
 * so left-click, right-click, mouse-up, and scroll-wheel work over EVERY Windows app
 * without requiring Visual Studio C++ Build Tools or native node addons.
 */
class WindowsMouseHook extends EventEmitter {
  constructor() {
    super();
    this.proc = null;
    this.buffer = '';
    this.stopped = false;
  }

  start() {
    if (process.platform !== 'win32') return;
    if (this.proc) return;
    this.stopped = false;

    const psScript = `
$code = @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public static class CatMouseHook {
    private const int WH_MOUSE_LL = 14;
    private const int WM_LBUTTONDOWN = 0x0201;
    private const int WM_LBUTTONUP = 0x0202;
    private const int WM_RBUTTONDOWN = 0x0204;
    private const int WM_MOUSEWHEEL = 0x020A;

    private delegate IntPtr LowLevelMouseProc(int nCode, IntPtr wParam, IntPtr lParam);
    private static LowLevelMouseProc _proc = HookCallback;
    private static IntPtr _hookID = IntPtr.Zero;

    [StructLayout(LayoutKind.Sequential)]
    private struct POINT { public int x; public int y; }

    [StructLayout(LayoutKind.Sequential)]
    private struct MSLLHOOKSTRUCT {
        public POINT pt;
        public uint mouseData;
        public uint flags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    public static void Run() {
        using (Process curProcess = Process.GetCurrentProcess())
        using (ProcessModule curModule = curProcess.MainModule) {
            _hookID = SetWindowsHookEx(WH_MOUSE_LL, _proc, GetModuleHandle(curModule.ModuleName), 0);
        }
        Application.Run();
        if (_hookID != IntPtr.Zero) UnhookWindowsHookEx(_hookID);
    }

    private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
        if (nCode >= 0) {
            int msg = wParam.ToInt32();
            if (msg == WM_LBUTTONDOWN) {
                Console.WriteLine("D");
            } else if (msg == WM_LBUTTONUP) {
                Console.WriteLine("U");
            } else if (msg == WM_RBUTTONDOWN) {
                Console.WriteLine("R");
            } else if (msg == WM_MOUSEWHEEL) {
                MSLLHOOKSTRUCT hs = Marshal.PtrToStructure<MSLLHOOKSTRUCT>(lParam);
                short delta = (short)((hs.mouseData >> 16) & 0xffff);
                Console.WriteLine("W:" + delta);
            }
        }
        return CallNextHookEx(_hookID, nCode, wParam, lParam);
    }

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelMouseProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr GetModuleHandle(string lpModuleName);
}
"@
Add-Type -TypeDefinition $code -ReferencedAssemblies System.Windows.Forms
[CatMouseHook]::Run()
`;

    try {
      this.proc = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
      );

      this.proc.stdout.setEncoding('utf8');
      this.proc.stdout.on('data', (chunk) => {
        this.buffer += chunk;
        let idx;
        while ((idx = this.buffer.indexOf('\n')) >= 0) {
          const line = this.buffer.slice(0, idx).trim();
          this.buffer = this.buffer.slice(idx + 1);
          if (line === 'D') {
            this.emit('event', { type: 'down' });
          } else if (line === 'U') {
            this.emit('event', { type: 'up' });
          } else if (line === 'R') {
            this.emit('event', { type: 'rdown' });
          } else if (line.startsWith('W:')) {
            const delta = parseInt(line.slice(2), 10) || 120;
            this.emit('event', { type: 'wheel', delta });
          }
        }
      });

      this.proc.on('exit', () => {
        this.proc = null;
      });
      this.proc.on('error', () => {
        this.proc = null;
      });
    } catch {
      this.proc = null;
    }
  }

  stop() {
    this.stopped = true;
    if (this.proc) {
      try {
        this.proc.kill();
      } catch {
        // Ignore cleanup errors
      }
      this.proc = null;
    }
  }
}

module.exports = { WindowsMouseHook };
