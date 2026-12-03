import { createHash, randomBytes } from "crypto";

// unguessable token for cookies and emailed links
export const randomToken = () => randomBytes(32).toString("base64url");

// tokens are stored hashed; sha256 is enough because they are long and random (unlike passwords)
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
