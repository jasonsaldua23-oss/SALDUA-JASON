import bcrypt from "bcryptjs";

// tests lower the cost through BCRYPT_ROUNDS so they run fast
const rounds = () => Number(process.env.BCRYPT_ROUNDS) || 12;

export const hashPassword = (password: string) => bcrypt.hash(password, rounds());

export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash);

// a real hash to compare against when the email is unknown, so a wrong email takes as long as a wrong password
let dummyHash: string | undefined;
export const burnPasswordCheck = async (password: string) => {
    dummyHash ??= await bcrypt.hash("not-a-real-password-1", rounds());
    await bcrypt.compare(password, dummyHash);
}
