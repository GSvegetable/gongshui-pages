(() => {
  const $ = id => document.getElementById(id);
  const form = $('auth-form');
  const emailInput = $('auth-email');
  const passwordInput = $('auth-password');
  const message = $('auth-message');
  const submit = $('auth-submit');
  const title = $('auth-title');
  const tabs = $('auth-tabs');
  const emailField = $('auth-email-field');
  const usernameField = $('auth-username-field');
  const usernameInput = $('auth-username');
  const codeField = $('auth-code-field');
  const codeInput = $('auth-code');
  const forgotBtn = $('auth-forgot');
  const resendBtn = $('auth-resend');
  const langBtn = $('auth-lang');
  const socialBox = $('auth-social');
  const socialDivider = $('auth-divider');
  const googleBtn = $('auth-google');
  const githubBtn = $('auth-github');
  const minPasswordLength = window.siteAuth.minimumPasswordLength || 12;

  let mode = 'signin';     // 'signin' | 'signup'
  let recovery = false;    // 从重置密码邮件链接进来
  let awaitingCode = false;
  let lang = (() => { try { const saved = localStorage.getItem('site-language'); return ['zh','en','ja'].includes(saved) ? saved : 'zh'; } catch (_) { return 'zh'; } })();

  const I18N = {
    zh: {
      backHome: '返回首页　↗', tabSignin: '登录', tabSignup: '注册',
      continueGoogle: '使用 Google 继续', continueGithub: '使用 GitHub 继续', orEmail: '或使用邮箱',
      privacyLink: '查阅完整隐私政策 ↗', privacyKicker: 'LEGAL / DATA PROCESSING',
      privacyTitle: '隐私政策与数据处理说明',
      privacyLead: '本摘要陈述本站数据处理的核心事实，完整条款以《隐私政策》为准；术语依 GDPR 第 4 条与 GB/T 35273 定义。',
      privacyH1: '处理者与处理方',
      privacyB1: '宫水.com 为数据控制者；Supabase 作为受托处理方提供身份认证、数据库与边缘函数，处理活动受数据处理协议约束。',
      privacyH2: '处理范围与合法性基础',
      privacyB2: '处理对象限于账号主体标识（邮箱、OAuth 主体标识、用户名）、单向哈希后的设备防滥用标识、收藏与界面偏好。合法性基础为履行账号服务之必要及数据主体同意；本站不实施自动化决策，不构建广告画像。',
      privacyH3: '第三方处理者与跨境传输',
      privacyB3: '身份验证由 Google / GitHub 提供方完成，仅接收认证所需的稳定标识与基础资料；口令泄露筛查仅向 Have I Been Pwned 传输 SHA-1 摘要前 5 位（k-匿名），明文口令与完整摘要不出本站。跨境传输依标准合同条款（SCC）执行。',
      privacyH4: '留存期限与数据主体权利',
      privacyB4: '账号数据留存至账号注销或撤回同意，限流与风控摘要最长留存 24 小时。数据主体可行使查阅、更正、删除、限制处理、可携带与撤回同意之权利；请求经身份核验后 15 个工作日内答复。',
      username: '用户名', emailOrUsername: '邮箱 / 用户名', email: '邮箱地址', password: '密码', verificationCode: '邮箱验证码',
      titleSignin: '登录', titleSignup: '注册', titleRecovery: '设置新密码',
      enter: '登录', create: '发送验证码', verify: '验证并创建账号', save: '保存新密码',
      signingIn: '登录中…', creating: '创建中…', saving: '保存中…',
      forgot: '忘记密码？', resend: '重新发送确认邮件',
      placeholderPwd: '至少 12 位', placeholderPwdSignin: '你的密码',
      highRisk: '这台设备在 24 小时内注册了多个账号，这个账号的收藏和偏好同步暂时受限。',
      needConfirm: '验证码已发送到你的邮箱，请输入邮件中的 6 位数字完成注册。',
      resendOk: '确认邮件已重发，去收件箱看看。',
      resetSent: '重置密码的邮件已发送，去查收。',
      pwdUpdated: '密码已改好，正在回主页…',
      signedIn: '成功，正在回主页…',
      errEmail: '请填写邮箱或用户名', errEmailFormat: '请输入有效的邮箱地址', errUsername: '用户名要 4–9 位，只能用字母、数字、下划线和短横线', errCode: '请输入邮件中的 6 位验证码', errPwdSignin: '密码至少要 6 位', errPwd: '新密码至少需要 12 位',
      recoveryOk: '链接已生效，设个新密码吧',
      oauthNoRedirect: '登录跳转没有完成，请检查网络或稍后重试。按钮已恢复，可以重新选择登录方式。'
    },
    en: {
      backHome: 'Back to home ↗', tabSignin: 'Sign in', tabSignup: 'Sign up',
      continueGoogle: 'Continue with Google', continueGithub: 'Continue with GitHub', orEmail: 'OR USE EMAIL',
      privacyLink: 'Read the full Privacy Policy ↗', privacyKicker: 'LEGAL / DATA PROCESSING',
      privacyTitle: 'Privacy Policy & Data Processing Notice',
      privacyLead: 'This summary states the material facts of data processing on this site; the full Privacy Policy governs in case of conflict. Terms follow GDPR Art. 4 and GB/T 35273.',
      privacyH1: 'Controller and processor',
      privacyB1: 'Gongshui.com is the data controller. Supabase acts as processor for authentication, database and edge functions under a data processing agreement.',
      privacyH2: 'Scope and lawful basis',
      privacyB2: 'Processing is limited to account identifiers (email, OAuth subject identifier, username), a one-way hashed abuse-prevention device token, bookmarks and interface preferences. Lawful bases: performance of the account service and consent. No automated decision-making or advertising profiles.',
      privacyH3: 'Third-party processors and transfers',
      privacyB3: 'Identity verification is performed by Google / GitHub, which return only the stable identifier and basic profile required for sign-in. Breached-password screening sends only the first 5 characters of a SHA-1 digest to Have I Been Pwned (k-anonymity); plaintext passwords and full digests never leave this site. Cross-border transfers rely on Standard Contractual Clauses.',
      privacyH4: 'Retention and data-subject rights',
      privacyB4: 'Account data is retained until account deletion or withdrawal of consent; rate-limit and risk digests are kept for at most 24 hours. Data subjects may request access, rectification, erasure, restriction, portability and withdrawal of consent under GDPR Arts. 15-22; verified requests are answered within 15 business days.',
      username: 'Username', emailOrUsername: 'Email / username', email: 'Email address', password: 'Password', verificationCode: 'Email code',
      titleSignin: 'Sign in', titleSignup: 'Sign up', titleRecovery: 'Set a new password',
      enter: 'Sign in', create: 'Send code', verify: 'Verify & create account', save: 'Save password',
      signingIn: 'Signing in…', creating: 'Creating…', saving: 'Saving…',
      forgot: 'Forgot password?', resend: 'Resend confirmation email',
      placeholderPwd: 'At least 12 characters', placeholderPwdSignin: 'Your password',
      highRisk: 'Multiple accounts were created from this device within 24 hours, so bookmark and preference sync is temporarily limited.',
      needConfirm: 'A 6-digit code has been sent to your email. Enter it to finish creating your account.',
      resendOk: 'Confirmation email sent again — check your inbox.',
      resetSent: 'Password reset email sent — check your inbox.',
      pwdUpdated: 'Password updated. Heading back…',
      signedIn: 'Signed in. Heading back…',
      errEmail: 'Enter your email or username',
      errEmailFormat: 'Enter a valid email address',
      errUsername: 'Username needs 4–9 characters: letters, numbers, _ or -',
      errCode: 'Enter the 6-digit code from your email',
      errPwdSignin: 'Password needs at least 6 characters', errPwd: 'New passwords need at least 12 characters',
      recoveryOk: 'Link accepted — set a new password.',
      oauthNoRedirect: 'The sign-in page did not open. Check your connection and try again; the buttons are ready to use.'
    },
    ja: {
      backHome: 'ホームへ戻る ↗', tabSignin: 'ログイン', tabSignup: '新規登録',
      continueGoogle: 'Google で続行', continueGithub: 'GitHub で続行', orEmail: 'またはメールアドレス',
      privacyLink: 'プライバシーポリシー全文を読む ↗', privacyKicker: 'LEGAL / DATA PROCESSING',
      privacyTitle: 'プライバシーポリシー・データ処理に関する説明',
      privacyLead: '本要約は当サイトのデータ処理に関する主要な事実を記載するものであり、詳細はプライバシーポリシー本文に従います。',
      privacyH1: '管理者および処理者',
      privacyB1: '宮水.com をデータ管理者とし、Supabase が認証・データベース・エッジ関数の処理者としてデータ処理契約に基づき処理を行います。',
      privacyH2: '処理の範囲および合法性の根拠',
      privacyB2: '処理対象はアカウント識別子（メールアドレス、OAuth サブジェクト識別子、ユーザー名）、一方向ハッシュ化された不正利用防止用デバイストークン、ブックマークおよび界面設定に限られます。根拠はアカウントサービスの履行および同意です。自動化された意思決定および広告プロファイリングは行いません。',
      privacyH3: '第三者処理者および越境移転',
      privacyB3: '本人確認は Google / GitHub が行い、ログインに必要な安定した識別子と基本プロフィールのみを受け取ります。漏洩パスワード照合では Have I Been Pwned に SHA-1 ダイジェストの先頭 5 文字のみを送信し（k-匿名）、平文パスワードおよび完全なダイジェストは外部に送信しません。越境移転は標準契約条項（SCC）に依拠します。',
      privacyH4: '保存期間およびデータ主体の権利',
      privacyB4: 'アカウントデータはアカウント削除または同意撤回まで保存し、レート制限・リスク摘要は最長 24 時間保存します。データ主体は GDPR 第 15〜22 条に基づくアクセス、訂正、削除、処理制限、データポータビリティおよび同意撤回の権利を行使できます。本人確認後 15 営業日以内に回答します。',
      username: 'ユーザー名', emailOrUsername: 'メール / ユーザー名', email: 'メールアドレス', password: 'パスワード', verificationCode: '確認コード',
      titleSignin: 'ログイン', titleSignup: '新規登録', titleRecovery: '新しいパスワード',
      enter: 'ログイン', create: '確認コードを送信', verify: '確認して登録', save: '保存',
      signingIn: 'ログイン中…', creating: '登録中…', saving: '保存中…',
      forgot: 'パスワードを忘れた場合', resend: '確認メールを再送',
      placeholderPwd: '12文字以上', placeholderPwdSignin: 'パスワードを入力',
      highRisk: 'この端末で短時間に複数の登録が行われたため、同期が一時的に制限されています。',
      needConfirm: 'メールに6桁の確認コードを送信しました。入力して登録を完了してください。',
      resendOk: '確認メールを再送しました。受信箱をご確認ください。',
      resetSent: 'パスワード再設定メールを送信しました。',
      pwdUpdated: 'パスワードを更新しました。ホームに戻ります…',
      signedIn: 'ログインしました。ホームに戻ります…',
      errEmail: 'メールアドレスまたはユーザー名を入力してください', errEmailFormat: '有効なメールアドレスを入力してください',
      errUsername: 'ユーザー名は4〜9文字です。英字・数字・_・- が使えます', errCode: 'メールに届いた6桁のコードを入力してください', errPwdSignin: 'パスワードは6文字以上です', errPwd: '新しいパスワードは12文字以上にしてください',
      recoveryOk: 'リンクを確認しました。新しいパスワードを設定してください。',
      oauthNoRedirect: 'ログイン画面へ移動できませんでした。通信を確認して再試行してください。'
    }
  };

  const t = key => (I18N[lang] && I18N[lang][key]) || I18N.zh[key] || key;

  const show = (text, ok) => {
    message.textContent = text || '';
    message.hidden = !text;
    message.classList.toggle('is-ok', !!ok);
  };

  const applyLang = () => {
    document.documentElement.lang = lang === 'en' ? 'en' : lang === 'ja' ? 'ja' : 'zh-CN';
    try { localStorage.setItem('site-language', lang); } catch (_) {}
    document.querySelectorAll('[data-i18n]').forEach(node => {
      node.textContent = t(node.dataset.i18n);
    });
    langBtn.textContent = lang === 'zh' ? 'EN' : lang === 'en' ? '日本語' : '中文';
    render();
  };

  langBtn.addEventListener('click', () => { lang = lang === 'zh' ? 'en' : lang === 'en' ? 'ja' : 'zh'; applyLang(); });

  const submitLabel = () => {
    if (recovery) return t('save');
    if (mode === 'signup' && awaitingCode) return t('verify');
    return mode === 'signup' ? t('create') : t('enter');
  };

  const render = () => {
    if (recovery) {
      title.textContent = t('titleRecovery');
      emailField.hidden = true;
      usernameField.hidden = true;
      codeField.hidden = true;
      tabs.hidden = true;
      socialBox.hidden = true;
      socialDivider.hidden = true;
      passwordInput.setAttribute('autocomplete', 'new-password');
      passwordInput.placeholder = t('placeholderPwd');
      forgotBtn.hidden = true;
    } else {
      title.textContent = mode === 'signup' ? t('titleSignup') : t('titleSignin');
      emailField.hidden = false;
      emailField.querySelector('label').textContent = mode === 'signup' ? t('email') : t('emailOrUsername');
      emailInput.type = mode === 'signup' ? 'email' : 'text';
      emailInput.placeholder = mode === 'signup' ? 'name@example.com' : (lang === 'en' ? 'Email or username' : lang === 'ja' ? 'メールアドレスまたはユーザー名' : '邮箱地址或用户名');
      usernameField.hidden = mode !== 'signup';
      codeField.hidden = !(mode === 'signup' && awaitingCode);
      tabs.hidden = false;
      socialBox.hidden = false;
      socialDivider.hidden = false;
      passwordInput.setAttribute('autocomplete', mode === 'signup' ? 'new-password' : 'current-password');
      passwordInput.placeholder = mode === 'signup' ? t('placeholderPwd') : t('placeholderPwdSignin');
      forgotBtn.hidden = mode === 'signup';
    }
    if (!submit.disabled) submit.textContent = submitLabel();
  };

  tabs.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      mode = tab.dataset.mode;
      tabs.querySelectorAll('.auth-tab').forEach(other => {
        const on = other === tab;
        other.classList.toggle('is-active', on);
        other.setAttribute('aria-selected', String(on));
      });
      show('');
      render();
    });
  });

  forgotBtn.addEventListener('click', async () => {
    const email = emailInput.value.trim();
    if (!email) return show(t('errEmail'));
    if (!email.includes('@')) return show(t('errEmailFormat'));
    try {
      await window.siteAuth.requestReset(email);
      show(t('resetSent'), true);
    } catch (error) {
      show(error && error.message ? error.message : '出了点问题，再试一次');
    }
  });

  resendBtn.addEventListener('click', async () => {
    const email = emailInput.value.trim();
    if (!email) return show(t('errEmail'));
    resendBtn.disabled = true;
    try {
      await window.siteAuth.resendConfirmation(email);
      show(t('resendOk'), true);
    } catch (error) {
      show(error && error.message ? error.message : '出了点问题，再试一次');
    }
    resendBtn.disabled = false;
  });

  let socialWatchdog = null;
  const resetSocialButtons = () => {
    if (socialWatchdog) { clearTimeout(socialWatchdog); socialWatchdog = null; }
    googleBtn.disabled = false;
    githubBtn.disabled = false;
  };
  // OAuth 页面可能被浏览器保存在 BFCache；取消授权返回时必须恢复按钮状态。
  window.addEventListener('pageshow', resetSocialButtons);
  window.addEventListener('pagehide', () => { resetSocialButtons(); });

  const startSocialLogin = async provider => {
    show('');
    const startedAtUrl = location.href;
    googleBtn.disabled = true;
    githubBtn.disabled = true;
    try {
      await window.siteAuth.signInWithOAuth(provider, mode === 'signup' ? 'signup' : 'signin');
      // 如果浏览器拦截跳转、网络异常或授权地址没有真正打开，不能让按钮永久禁用。
      socialWatchdog = setTimeout(() => {
        if (location.href === startedAtUrl && document.visibilityState === 'visible') {
          resetSocialButtons();
          show(t('oauthNoRedirect'), false);
        }
      }, 15000);
    } catch (error) {
      resetSocialButtons();
      show(error && error.message ? error.message : '第三方登录暂时不可用，请稍后再试');
    }
  };
  googleBtn.addEventListener('click', () => startSocialLogin('google'));
  githubBtn.addEventListener('click', () => startSocialLogin('github'));

  form.addEventListener('submit', async event => {
    event.preventDefault();
    show('');

    if (recovery) {
      const password = passwordInput.value;
      if (password.length < minPasswordLength) return show(t('errPwd'));
      submit.disabled = true;
      submit.textContent = t('saving');
      try {
        await window.siteAuth.updatePassword(password);
        show(t('pwdUpdated'), true);
        setTimeout(() => { location.href = './index.html'; }, 900);
      } catch (error) {
        show(error && error.message ? error.message : '出了点问题，再试一次');
        submit.disabled = false;
        render();
      }
      return;
    }

    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (!email) return show(t('errEmail'));

    if (mode === 'signin') {
      if (!email.includes('@') && !window.siteAuth.usernamePattern.test(email)) return show(t('errEmailFormat'));
      if (password.length < 6) return show(t('errPwdSignin'));
    } else if (!awaitingCode) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return show(t('errEmailFormat'));
      if (!window.siteAuth.usernamePattern.test(usernameInput.value.trim())) return show(t('errUsername'));
      if (password.length < minPasswordLength) return show(t('errPwd'));
    } else if (!/^\d{6}$/.test(codeInput.value.trim())) {
      return show(t('errCode'));
    }

    submit.disabled = true;
    submit.textContent = mode === 'signup' && awaitingCode ? t('verify') : (mode === 'signup' ? t('creating') : t('signingIn'));
    try {
      let payload;
      if (mode === 'signup' && awaitingCode) {
        payload = await window.siteAuth.verifySignupOtp({ email, token: codeInput.value.trim() });
      } else if (mode === 'signup') {
        payload = await window.siteAuth.signUp({ email, password, username: usernameInput.value.trim() });
        if (payload.needConfirm) {
          awaitingCode = true;
          show(t('needConfirm'), true);
          submit.disabled = false;
          render();
          codeInput.focus();
          return;
        }
      } else {
        payload = await window.siteAuth.signIn({ email, password });
      }

      // 只有新账号注册完成后才登记风控；普通登录绝不能增加注册计数。
      if (mode === 'signup' && window.siteRisk) {
        try {
          await window.siteRisk.record(payload.userId, payload.username);
          await window.siteRisk.evaluate();
        } catch (_) {}
        if (window.siteRisk.highRisk) {
          show(t('highRisk'), false);
          submit.disabled = false;
          render();
          return;
        }
      }
      show(t('signedIn'), true);
      setTimeout(() => { location.href = './index.html'; }, 700);
    } catch (error) {
      show(error && error.message ? error.message : '出了点问题，再试一次');
      submit.disabled = false;
      render();
    }
  });

  // 页面加载：先接住邮件链接里带回来的令牌
  window.siteAuth.restore().then(async account => {
    const oauth = window.siteAuth.redirect || {};
    if (oauth.error) show(oauth.error, false);
    if (account && oauth.isNewUser && window.siteRisk) {
      try {
        await window.siteRisk.record(account.id, account.username);
        await window.siteRisk.evaluate();
        if (window.siteRisk.highRisk) {
          show(t('highRisk'), false);
          return;
        }
      } catch (_) {}
    }
    let kind = window.siteAuth.redirect && window.siteAuth.redirect.type;
    if (!kind) {
      try { kind = sessionStorage.getItem('site-auth-redirect'); } catch (_) {}
    }
    if (kind) { try { sessionStorage.removeItem('site-auth-redirect'); } catch (_) {} }
    if (kind === 'recovery') {
      recovery = true;
      render();
      show(t('recoveryOk'), true);
      passwordInput.focus();
      return;
    }
    if (window.siteRisk) {
      window.siteRisk.status().then(risk => {
        if (risk) show(t('highRisk'), false);
      });
    }
    if (account && (account.username || account.email)) location.replace('./index.html');
  });

  applyLang();
})();
