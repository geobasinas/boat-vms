import { ResponseError } from "@boatdev/sdk";

export async function formatBoatError(err: unknown): Promise<{ status: number; message: string }> {
  if (err instanceof ResponseError) {
    const status = err.response.status;
    try {
      const body = (await err.response.json()) as {
        error?: { message?: string };
        message?: string;
        code?: string;
      };
      const msg = body?.error?.message ?? body?.message ?? body?.code ?? `Boat API error (${status})`;
      return { status, message: msg };
    } catch {
      return { status, message: `Boat API error (${status})` };
    }
  }
  if (err instanceof Error) {
    return { status: 500, message: err.message };
  }
  return { status: 500, message: "Unexpected server error" };
}
