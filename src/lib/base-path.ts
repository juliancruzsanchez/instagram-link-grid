/** The path the app is mounted under on the domain. */
export const BASE_PATH = "/links";

export const apiUrl = (path: string): string => BASE_PATH + path;