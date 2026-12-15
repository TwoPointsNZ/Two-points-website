/* Two Points store accounts: customers sign in with Shopify (an emailed code, no password).
   `shop` is the Shopify store's own address. `clientId` comes from Shopify admin:
   Headless sales channel → Customer Account API → Client ID (public client).
   The client ID is not a secret. Leave it blank and accounts stay switched off
   (the account icon is hidden and nothing loads).
   If `shop` ever changes, change the same address in connect-src in .htaccess. */
window.TP_ACCOUNT = window.TP_ACCOUNT || {
  shop: 'nzgwka-ak.myshopify.com',
  clientId: ''
};
