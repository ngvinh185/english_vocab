import { e, icon } from './lib/ui.js';

// Full-page sign-in, sign-up and password reset. The form keeps id 'auth-form' so app.js handles it as before.
const COPY = {
  login: ['Chào mừng trở lại! 👋', 'Đăng nhập để tiếp tục hành trình học tập', 'Đăng nhập'],
  signup: ['Tạo tài khoản LexiLane', 'Lưu bộ từ, lộ trình và tiến độ trên mọi thiết bị', 'Tạo tài khoản'],
  reset: ['Lấy lại mật khẩu', 'Nhập email, chúng tôi gửi hướng dẫn đặt lại mật khẩu', 'Gửi hướng dẫn'],
};

const field = (labelText, iconName, input, extra = '') =>
  `<label class='auth-field'><span>${labelText}</span><span class='auth-input'>${icon(iconName)}${input}${extra}</span></label>`;

const googleMark = `<svg class='g-mark' viewBox='0 0 24 24' aria-hidden='true'><path fill='#4285F4' d='M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z'/><path fill='#34A853' d='M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z'/><path fill='#FBBC05' d='M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8z'/><path fill='#EA4335' d='M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z'/></svg>`;

const illustration = `<div class='auth-art' aria-hidden='true'>
  <svg class='auth-art-scene' viewBox='0 0 420 300'>
    <path class='auth-road' d='M70 270c-40-40 10-80 60-70s90 10 120-30 70-90 120-100'/>
    <path class='auth-road-dash' d='M70 270c-40-40 10-80 60-70s90 10 120-30 70-90 120-100'/>
    <ellipse cx='205' cy='232' rx='105' ry='16' class='auth-shadow'/>
    <g transform='rotate(-8 205 160)'>
      <rect x='125' y='70' width='160' height='140' rx='18' class='auth-screen-back'/>
      <rect x='118' y='62' width='160' height='140' rx='18' class='auth-screen'/>
      <rect x='136' y='80' width='124' height='88' rx='8' class='auth-screen-inner'/>
      <path d='M170 124l18 18 36-40' class='auth-tick'/>
      <rect x='150' y='180' width='70' height='7' rx='3.5' class='auth-bar'/>
    </g>
    <circle cx='372' cy='40' r='30' class='auth-badge'/><path d='M358 40l10 10 20-22' class='auth-badge-tick'/>
    <path class='auth-spark gold' d='M128 20l5 13 13 5-13 5-5 13-5-13-13-5 13-5z'/>
    <path class='auth-spark gold' d='M320 160l4 10 10 4-10 4-4 10-4-10-10-4 10-4z'/>
    <path class='auth-spark violet' d='M160 42l3 7 7 3-7 3-3 7-3-7-7-3 7-3z'/>
    <path class='auth-spark violet' d='M50 248l3 7 7 3-7 3-3 7-3-7-7-3 7-3z'/>
  </svg>
  <div class='auth-chip word'><strong>depend</strong><span>/dɪˈpend/</span><span>phụ thuộc</span>${icon('sound')}</div>
  <div class='auth-chip goal'><span>TOEIC</span><strong>750+</strong></div>
  <div class='auth-chip streak'>🔥 Chuỗi 7 ngày</div>
  <div class='auth-chip phrase'>${icon('check')} từ &amp; cụm từ</div>
</div>`;

export function authPageView(s) {
  const { mode = 'login', email = '' } = s.authPage || {};
  const [title, subtitle, submit] = COPY[mode] || COPY.login;
  const signup = mode === 'signup', reset = mode === 'reset';
  const google = reset ? '' : `<button class='auth-google' data-action='google-login' ${s.googleEnabled ? '' : 'disabled'}>${googleMark}Tiếp tục với Google</button>
    ${s.googleEnabled ? '' : `<small class='auth-note'>Đăng nhập Google chưa được bật.</small>`}
    <div class='auth-divider'><span>Hoặc ${signup ? 'đăng ký' : 'đăng nhập'} bằng email</span></div>`;
  const form = `<form id='auth-form' data-mode='${mode}'>
    ${signup ? field('Tên hiển thị', 'users', `<input name='display_name' maxlength='100' autocomplete='name' placeholder='Tên của bạn' required>`) : ''}
    ${field('Email', 'mail', `<input type='email' name='email' value='${e(email)}' autocomplete='email' placeholder='ban@email.com' required autofocus>`)}
    ${reset ? '' : field('Mật khẩu', 'lock', `<input type='password' name='password' autocomplete='${signup ? 'new-password' : 'current-password'}' ${signup ? `minlength='10'` : ''} placeholder='${signup ? 'Tối thiểu 10 ký tự' : 'Mật khẩu của bạn'}' required>`,
      `<button type='button' class='auth-eye' data-action='toggle-password' aria-label='Hiện mật khẩu' aria-pressed='false'>${icon('eye')}</button>`)}
    ${mode === 'login' ? `<div class='auth-row'><button type='button' class='auth-link' data-action='auth-reset'>Quên mật khẩu?</button></div>` : ''}
    <p id='auth-message' role='status'></p>
    <button class='auth-submit'>${submit}</button>
  </form>`;
  const foot = signup ? `Đã có tài khoản? <button class='auth-link' data-action='auth-login'>Đăng nhập</button>`
    : reset ? `Nhớ ra mật khẩu rồi? <button class='auth-link' data-action='auth-login'>Đăng nhập</button>`
    : `Bạn chưa có tài khoản? <button class='auth-link' data-action='auth-signup'>Đăng ký miễn phí</button>`;
  return `<div class='auth-page'>
  <header class='auth-top'>
    <button class='auth-brand' data-action='auth-close' aria-label='Về trang học'><span class='brand-mark'>${icon('book')}</span><span>LexiLane<small>Một chút mỗi ngày</small></span></button>
    <button class='auth-guest' data-action='auth-close'><span class='auth-long'>Học thử không cần tài khoản</span><span class='auth-short'>Học thử</span></button>
  </header>
  <main class='auth-main' id='main-content'>
    <section class='auth-hero'>
      <h1>Nhớ từ hôm nay.<br>Dùng được ngày mai.</h1>
      <p>Một bước nhỏ hôm nay, một thói quen tốt ngày mai.<br>Học từ vựng TOEIC mỗi ngày cùng LexiLane.</p>
      ${illustration}
    </section>
    <section class='auth-side'>
      <div class='auth-card'>
        <div class='auth-card-brand'><span class='brand-mark'>${icon('book')}</span>LexiLane</div>
        <h2>${title}</h2>
        <p class='auth-sub'>${subtitle}</p>
        ${google}${form}
        <p class='auth-foot'>${foot}</p>
        ${mode === 'login' ? `<button class='auth-link small' data-action='auth-email-help'>Chưa nhận được email xác nhận?</button>` : ''}
      </div>
    </section>
  </main>
</div>`;
}
