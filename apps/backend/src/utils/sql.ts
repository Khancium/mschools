/** Makes user input match literally inside LIKE patterns. */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");
