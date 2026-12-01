const lightPaint: Readonly<Record<string, string>> = {
  // Canvas, nested surfaces, and engineering blocks.
  '#080f1e': '#ffffff',
  '#101b2e': '#f5f8fc',
  '#102038': '#f1f7fe',
  '#111b31': '#f4f2fc',
  '#111c30': '#f6f8fb',
  '#17253b': '#ecf1f7',
  '#22334b': '#e5edf6',
  '#233658': '#e0e9f8',
  '#26354b': '#e3eaf3',
  '#263f60': '#dbe7f5',
  '#41536e': '#d4e0ee',
  '#3c4d72': '#dde6f6',
  '#ffffff': '#ffffff',

  // Azure runtime and integration.
  '#144a80': '#d5e8fc',
  '#15568c': '#cde4fa',
  '#155da0': '#d1e6fb',
  '#185589': '#d3e6fa',
  '#1d4877': '#dceafb',
  '#223d57': '#e2edf9',
  '#254c77': '#dce9f7',
  '#28566b': '#dceff6',

  // Agent intelligence and orchestration.
  '#30245c': '#e3dcf9',
  '#493880': '#e8e0fa',
  '#564497': '#d9ccf7',
  '#6853a2': '#dcd0f6',
  '#6b55aa': '#dcd0f6',
  '#7059ad': '#dcd0f6',

  // Governance, data, and decisions.
  '#0b302f': '#eaf7f4',
  '#103a35': '#def3e9',
  '#104942': '#e0f3ed',
  '#11665e': '#cceee4',
  '#13666d': '#cdeef0',
  '#155d67': '#d5eef1',
  '#164b4a': '#d9efed',
  '#175e58': '#d1ebe7',
  '#196a60': '#caeae2',
  '#2a8075': '#bce4dd',
  '#8a303e': '#f7dce3',
  '#996018': '#f8e6c6',

  // Ink and linework.
  '#26364e': '#9dafc5',
  '#344966': '#839bb6',
  '#536780': '#546c89',
  '#59728e': '#647d9a',
  '#6655a0': '#765ab2',
  '#7790b4': '#465f80',
  '#3b82f6': '#245b96',
  '#8b5cf6': '#7351bd',
  '#a78bfa': '#765ab2',
  '#14b8a6': '#08645a',
  '#34d399': '#096347',
  '#5eead4': '#126356',
  '#6ee7b7': '#155d47',
  '#93c5fd': '#1a4a7c',
  '#99f6e4': '#245b52',
  '#a5b8d2': '#3e536d',
  '#ddd6fe': '#44376e',
  '#e2e8f0': '#263b54',
  '#f1f5f9': '#0f172a',
  '#fbbf24': '#7b450b',
}

export function lightSvg(svg: string): string {
  return svg
    .replace(/(\s(?:fill|stroke)=")(#[\da-f]{6})"/gi, (_match, attribute: string, color: string) => {
      const paint = lightPaint[color.toLowerCase()]
      if (!paint) throw new Error(`Missing light-theme paint for ${color}.`)
      return `${attribute}${paint}"`
    })
    .replaceAll('fill="#ffffff" fill-opacity=".12"', 'fill="#ffffff" fill-opacity=".88"')
}
