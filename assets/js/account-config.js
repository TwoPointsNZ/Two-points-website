/* Two Points store accounts: where the accounts database lives.
   Leave both blank and accounts stay switched off (the account icon is hidden and nothing loads).
   `key` is the PUBLIC ("publishable" / anon) key only. It is safe in a web page: the database's own
   rules decide what each signed-in person can see. NEVER put a secret or service key here.
   When filling these in, also add the same address to connect-src in .htaccess. */
window.TP_ACCOUNT = window.TP_ACCOUNT || {
  url: '',   // e.g. 'https://abcdefgh.supabase.co'
  key: ''
};
