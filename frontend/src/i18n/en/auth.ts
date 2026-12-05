/** English strings: S-04 Log in and S-05 Forgot password. */
export const auth = {
  login: {
    title: "Log in",
    lead: "For donors, hospital requesters and blood bank staff.",
    username: "Username",
    password: "Password",
    submit: "Log in",
    submitting: "Logging in…",
    forgot: "Forgot your password?",
    noAccount: "Not a donor yet?",
    signup: "Register as a donor",
    invalid: "Username or password is incorrect.",
    throttled: "Too many attempts. Please wait a minute and try again.",
    welcome: "Welcome back, {name}",
    demoTitle: "Demo accounts (mock mode)",
    demoText: "Username donor, staff, lab, hospital or admin, with the password {password}.",
  },
  logout: {
    done: "You are logged out.",
  },
  forgot: {
    title: "Forgot your password?",
    lead: "Enter the email on your account and we will send you a reset link.",
    email: "Email",
    submit: "Send reset link",
    submitting: "Sending…",
    sentTitle: "Check your email",
    sentText: "If an account exists for {email}, a reset link is on its way. The link works for 30 minutes.",
    back: "Back to log in",
  },
} as const;
