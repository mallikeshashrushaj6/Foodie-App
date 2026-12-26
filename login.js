const supabaseClient = window.foodieSupabase;
const authForm = document.getElementById("auth-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const authStatus = document.getElementById("auth-status");
const authSubmit = document.getElementById("auth-submit");
const loginTab = document.getElementById("login-tab");
const signupTab = document.getElementById("signup-tab");
const emailMethod = document.getElementById("email-method");
const phoneMethod = document.getElementById("phone-method");
const emailModeTabs = document.getElementById("email-mode-tabs");
const emailFields = document.getElementById("email-fields");
const phoneFields = document.getElementById("phone-fields");
const phoneInput = document.getElementById("phone");
const otpGroup = document.getElementById("otp-group");
const otpInput = document.getElementById("otp");
const changePhoneButton = document.getElementById("change-phone");
let authMode = "login";
let authMethod = "email";
let otpSent = false;
let pendingPhone = "";

function setAuthStatus(message, type = "info") {
    authStatus.textContent = message;
    authStatus.className = `auth-status ${type}`;
}

function authErrorMessage(error) {
    if (error.message.toLowerCase().includes("unsupported phone provider")) {
        return "Phone sign-in is not enabled yet. In Supabase, enable Authentication → Providers → Phone and configure an SMS provider.";
    }

    return error.message;
}

function setAuthMode(mode) {
    authMode = mode;
    const isSignup = mode === "signup";

    loginTab.classList.toggle("active", !isSignup);
    signupTab.classList.toggle("active", isSignup);
    passwordInput.autocomplete = isSignup ? "new-password" : "current-password";
    updateAuthMethodUI();
    setAuthStatus("");
}

function setAuthMethod(method) {
    authMethod = method;
    const isEmail = method === "email";

    emailMethod.classList.toggle("active", isEmail);
    phoneMethod.classList.toggle("active", !isEmail);
    emailMethod.setAttribute("aria-selected", String(isEmail));
    phoneMethod.setAttribute("aria-selected", String(!isEmail));
    emailFields.disabled = !isEmail;
    emailModeTabs.hidden = !isEmail;
    document.getElementById("email-panel").hidden = !isEmail;
    document.getElementById("phone-panel").hidden = isEmail;
    phoneFields.disabled = isEmail;
    updateAuthMethodUI();
    setAuthStatus("");
}

function updateAuthMethodUI() {
    if (authMethod === "phone") {
        document.getElementById("login-title").textContent =
            otpSent ? "Verify your mobile number" : "Continue with mobile";
        authSubmit.textContent = otpSent ? "Verify code" : "Send code";
        otpGroup.hidden = !otpSent;
        otpInput.disabled = !otpSent;
        otpInput.required = otpSent;
        phoneInput.disabled = otpSent;
        return;
    }

    document.getElementById("login-title").textContent =
        authMode === "signup" ? "Create your account" : "Log in to order";
    authSubmit.textContent = authMode === "signup" ? "Create account" : "Log in";
}

function returnToApp() {
    const next = new URLSearchParams(window.location.search).get("next");

    if (next === "checkout") {
        window.location.replace("index.html?checkout=1");
    } else if (next === "profile") {
        window.location.replace("profile.html");
    } else if (next === "restaurant") {
        window.location.replace("restaurant.html");
    } else {
        window.location.replace("index.html");
    }
}

loginTab.addEventListener("click", () => setAuthMode("login"));
signupTab.addEventListener("click", () => setAuthMode("signup"));
emailMethod.addEventListener("click", () => setAuthMethod("email"));
phoneMethod.addEventListener("click", () => setAuthMethod("phone"));

changePhoneButton.addEventListener("click", () => {
    otpSent = false;
    pendingPhone = "";
    phoneInput.disabled = false;
    otpInput.value = "";
    updateAuthMethodUI();
    setAuthStatus("");
});

function normalizePhoneNumber(value) {
    return value.replace(/[\s()-]/g, "");
}

authForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!supabaseClient) {
        setAuthStatus(window.foodieSupabaseConfigError, "error");
        return;
    }

    const submittedMode = authMode;
    const submittedMethod = authMethod;
    authSubmit.disabled = true;
    loginTab.disabled = true;
    signupTab.disabled = true;
    emailMethod.disabled = true;
    phoneMethod.disabled = true;
    setAuthStatus(
        submittedMethod === "phone"
            ? otpSent ? "Verifying your code..." : "Sending your code..."
            : submittedMode === "signup" ? "Creating your account..." : "Signing in..."
    );

    try {
        if (submittedMethod === "phone") {
            if (!otpSent) {
                const phone = normalizePhoneNumber(phoneInput.value);

                if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
                    setAuthStatus("Enter a valid number with country code, such as +919876543210.", "error");
                    return;
                }

                const { error } = await supabaseClient.auth.signInWithOtp({
                    phone,
                    options: { shouldCreateUser: true }
                });

                if (error) {
                    setAuthStatus(`Could not send the code: ${authErrorMessage(error)}`, "error");
                    return;
                }

                pendingPhone = phone;
                otpSent = true;
                phoneInput.disabled = true;
                updateAuthMethodUI();
                setAuthStatus("Code sent by SMS. Enter it below to continue.", "success");
                return;
            }

            const { error } = await supabaseClient.auth.verifyOtp({
                phone: pendingPhone,
                token: otpInput.value.trim(),
                type: "sms"
            });

            if (error) {
                setAuthStatus(`Could not verify the code: ${authErrorMessage(error)}`, "error");
                return;
            }

            returnToApp();
            return;
        }

        const email = emailInput.value.trim();
        const password = passwordInput.value;
        const result = submittedMode === "signup"
            ? await supabaseClient.auth.signUp({
                email,
                password,
                options: {
                    emailRedirectTo: new URL("index.html", window.location.href).href
                }
            })
            : await supabaseClient.auth.signInWithPassword({ email, password });

        if (result.error) {
            setAuthStatus(result.error.message, "error");
            return;
        }

        if (submittedMode === "signup" && !result.data.session) {
            setAuthMode("login");
            setAuthStatus("Account created. Check your email to confirm it, then log in.", "success");
            return;
        }

        returnToApp();
    } catch (error) {
        setAuthStatus(`Authentication failed: ${error.message}`, "error");
    } finally {
        authSubmit.disabled = false;
        loginTab.disabled = false;
        signupTab.disabled = false;
        emailMethod.disabled = false;
        phoneMethod.disabled = false;
    }
});

async function initializeLoginPage() {
    if (!supabaseClient) {
        setAuthStatus(window.foodieSupabaseConfigError, "error");
        return;
    }

    try {
        const { data, error } = await supabaseClient.auth.getSession();

        if (error) {
            throw error;
        }

        if (data.session) {
            returnToApp();
        }
    } catch (error) {
        setAuthStatus(`Could not load your login session: ${error.message}`, "error");
    }
}

initializeLoginPage();
