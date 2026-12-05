/** Verify mutation + auto-verify when the page opens with ?code= (QR links). */
import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { normalizeCode, vanCode } from "@/lib/validation";
import { vanApi } from "../api";

export function useVanVerification(onCodeFromUrl: (code: string) => void) {
  const [params, setParams] = useSearchParams();
  const verify = useMutation({ mutationFn: vanApi.verify });
  const handledUrlCode = useRef(false);

  /** Verify a code and keep it in the URL so the result can be shared. */
  const { mutate } = verify;
  const run = useCallback(
    (raw: string) => {
      const code = normalizeCode(raw);
      setParams({ code }, { replace: true });
      mutate(code);
    },
    [mutate, setParams],
  );

  useEffect(() => {
    if (handledUrlCode.current) return;
    handledUrlCode.current = true;
    const code = normalizeCode(params.get("code") ?? "");
    if (code && !vanCode(code)) {
      onCodeFromUrl(code);
      run(code); // also rewrites ?code= in its canonical form (BB-MU-014)
    }
  }, [params, run, onCodeFromUrl]);

  return { verify, run };
}
