let profile = {},
  authChannel = "mobile";
async function identify() {
  profile = await (await fetch("/account")).json();
  el("account").textContent = profile.contact ? "Account" : "Sign in / Sign up";
}
function account(channel = "mobile") {
  if (profile.contact) {
    modal(
      '<h2>My account</h2><p id="who"></p><button onclick="submitAccount(\'logout\')">Sign out</button>',
    );
    el("who").textContent = profile.contact;
    return;
  }
  authChannel = channel;
  const mobile = channel === "mobile",
    password = ["login", "reset"].includes(channel);
  modal(`<small>SEATVERSE / ACCESS</small><h2>${password ? (channel === "login" ? "Password sign in" : "Reset password") : "Sign in or sign up"}</h2>
 <div class="switch"><button class="${mobile ? "active" : ""}" onclick="account()">Mobile OTP</button><button class="${channel === "email" ? "active" : ""}" onclick="account('email')">Email OTP</button></div>
 <form id="auth"><label>${password ? "Mobile number or email" : mobile ? "Indian mobile number (+91)" : "Email address"}<input id="contact" required type="${password ? "text" : mobile ? "tel" : "email"}" autocomplete="username" placeholder="${password ? "Registered contact" : mobile ? "10-digit number" : "you@example.com"}"></label>
 ${password ? '<label>Password<input id="password" type="password" minlength="10" maxlength="128" required></label>' : ""}
 <div id="verification" hidden><label>Verification code<input id="code" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" placeholder="Six digits"></label>
 <p>${profile.local ? "Demo mode · Read the code in the server Terminal." : "Check your messages."} Valid for 5 minutes.</p>
 <button type="button" onclick="submitAccount('send')">Resend code</button></div>
 <button class="primary" id="submit">${channel === "login" ? "Sign in" : "Send OTP"}</button></form>
 <p>First visit? Verification creates your account. Guest tickets remain in this browser after sign-out.</p>
 <button onclick="account('login')">Use password</button> <button onclick="account('reset')">Forgot password?</button>`);
  el("auth").onsubmit = (ev) => {
    ev.preventDefault();
    submitAccount(
      channel === "login"
        ? "login"
        : el("verification").hidden
          ? "send"
          : "verify",
    );
  };
}
async function submitAccount(action) {
  const payload =
    action === "logout"
      ? {}
      : {
          purpose: ["login", "reset"].includes(authChannel)
            ? authChannel
            : "access",
          contact: el("contact").value,
          code: el("code").value,
          password: action === "send" ? "" : el("password")?.value,
        };
  if (authChannel === "mobile" && payload.contact?.includes("@"))
    return notify("Use the Email OTP tab.");
  const r = await fetch("/account/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) return notify((await r.json()).error);
  if (action === "send") {
    el("message").textContent = "";
    el("verification").hidden = false;
    el("contact").readOnly = true;
    el("code").required = true;
    el("code").value = "";
    el("code").focus();
    el("submit").textContent = "Verify & continue";
  } else {
    dlg.close();
    await identify();
    await refresh();
    notify(profile.contact ? "Signed in" : "Signed out");
  }
}
