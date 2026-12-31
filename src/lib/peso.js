export const gb = (b) => `${(b / 1024 ** 3).toFixed(1)} GB`
export const peso = (b) => (b >= 1024 ** 3 ? gb(b) : `${Math.max(1, Math.round(b / 1024 ** 2))} MB`)
