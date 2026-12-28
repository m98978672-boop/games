/// <reference types="vite/client" />
declare module '*.lua?raw' {
  const src: string;
  export default src;
}
