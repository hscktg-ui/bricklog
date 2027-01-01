/**
 * 가입 버튼 차단 사유 — disabled 대신 토스트 회귀
 */
import { readFileSync } from "node:fs";
import {
  isSignupSubmitLocked,
  resolveSignupBlockReason,
} from "../lib/auth/signupFormGate.js";

let failed = 0;

function assert(label, cond) {
  if (!cond) {
    console.error("FAIL:", label);
    failed += 1;
  } else {
    console.log("OK:", label);
  }
}

const base = {
  termsAgreed: true,
  emailRegistered: false,
  phoneOptional: false,
  phoneBlocksSignup: false,
  phoneAvailabilityBlocks: false,
  password: "secret9",
};

assert("ready signup has no block", resolveSignupBlockReason(base) === "");
assert(
  "password confirm is not a gate",
  resolveSignupBlockReason({ ...base, password: "secret9" }) === ""
);
assert(
  "phone required blocks without sms",
  resolveSignupBlockReason({ ...base, phoneBlocksSignup: true }).includes("문자 인증")
);
assert("loading locks submit", isSignupSubmitLocked({ loading: true }));
assert(
  "missing terms does not lock button html",
  !isSignupSubmitLocked({ loading: false, signupLimited: false })
);

// Native validation runs before onSubmit, even for inputs inside closed details.
const form = readFileSync(new URL("../components/AuthForm.jsx", import.meta.url), "utf8");
const sms = readFileSync(new URL("../components/auth/PhoneSmsVerifyFields.jsx", import.meta.url), "utf8");
const optionalPanel = form.match(/<details[^>]*>[\s\S]*?<PhoneSmsVerifyFields\b[^>]*\/>/)?.[0];
assert("optional phone cannot prevent email signup", /\brequired=\{false\}/.test(optionalPanel));
assert("required mode keeps phone validation", /!phoneOptional \? \(\s*<PhoneSmsVerifyFields\b[^>]*\brequired\s/.test(form));
assert("tel input follows the caller's requirement", /type="tel"[^>]*\brequired=\{required\}/.test(sms));
assert("signup pause does not lock login or reset", /signupLimited:\s*mode === MODES.signup && signupLimited/.test(form));

if (failed > 0) {
  console.error(`\n${failed} assertion(s) failed`);
  process.exit(1);
}

console.log("\nPASS: signup form gate");
