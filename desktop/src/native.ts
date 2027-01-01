type Bridge = {
  postMessage(body:{cmd:string,args:object}):Promise<unknown>
}
declare global {
  interface Window {
    __TAURI__: {core:{invoke<T>(cmd:string,args?:object):Promise<T>}}
    webkit?: {messageHandlers?:{lexicon?:Bridge}}
  }
}

const bridge = window.webkit?.messageHandlers?.lexicon
export const mac = !!bridge
export const linux = !mac && /Linux/.test(navigator.userAgent)
export const system = mac ? 'macOS' : linux ? 'Linux' : 'Windows'
export const vault = mac ? 'el Llavero de macOS' : linux ? 'el llavero de Linux' : 'Windows'

export async function invoke<T>(cmd:string,args:object = {}):Promise<T> {
  if (!bridge) return window.__TAURI__.core.invoke<T>(cmd,args)
  try {
    return await bridge.postMessage({cmd,args}) as T
  } catch (error) {
    // WebKit wraps the native reply's error string in a JavaScript Error.
    throw error instanceof Error ? error.message : error
  }
}
