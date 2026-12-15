// Only the local application build may include privately acquired fonts.
const sheets = import.meta.glob('../ethen-fonts/fonts.css', { eager: true })
export const hasLocalFonts = Object.keys(sheets).length > 0
