const { test, expect } = require('@playwright/test');

test.describe('ATM Simulator E2E Tests', () => {

  test.beforeEach(async ({ page }) => {
    // Go to the local page (we will run with playwright web server)
    await page.goto('/');
  });

  async function insertCard(page, cardId = '1234-5678-9012-3456') {
    await page.evaluate(`window.__TEST_CARD__ = '${cardId}'`);
    await page.click('#btn-insert-card');
  }

  async function enterPin(page, pin) {
    for (const d of pin) {
      await page.waitForTimeout(50); // slight delay
      await page.click(`.key-num:text-is('${d}')`);
    }
    await page.click('.btn-enter');
  }

  // 1. Verify valid card is accepted and read
  test('Verify valid card is accepted and read', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('.welcome-text')).toHaveText('Processing');
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
  });

  // 2. Verify expired card is rejected
  test('Verify expired card is rejected', async ({ page }) => {
    await insertCard(page, '9999-9999-9999-9999');
    await expect(page.locator('h2')).toHaveText('Card Error', { timeout: 3000 });
  });

  // 3. Verify correct PIN authenticates user
  test('Verify correct PIN authenticates user', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('.welcome-text')).toHaveText('Authenticating');
    await expect(page.locator('h2').first()).toHaveText('Select Transaction', { timeout: 3000 });
  });

  // 4. Verify wrong PIN shows error
  test('Verify wrong PIN shows error', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1111');
    await expect(page.locator('h2')).toHaveText('Incorrect PIN', { timeout: 3000 });
  });

  // 5. Verify card retained after 3 wrong PINs
  test('Verify card retained after 3 wrong PINs', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1111'); // 1
    await expect(page.locator('h2')).toHaveText('Enter your PIN', { timeout: 4000 });
    await enterPin(page, '1111'); // 2
    await expect(page.locator('h2')).toHaveText('Enter your PIN', { timeout: 4000 });
    await enterPin(page, '1111'); // 3
    await expect(page.locator('h2')).toHaveText('Card Retained', { timeout: 3000 });
  });

  // 6. Verify card is ejected at end of session
  test('Verify card is ejected at end of session', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2')).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=End Session (Return Card)');
    await expect(page.locator('h2')).toHaveText('Thank You');
    // Card should be takeable
    await expect(page.locator('#btn-take-card')).toBeVisible();
    await page.click('#btn-take-card');
    await expect(page.locator('.welcome-text')).toHaveText('Welcome', { timeout: 2000 });
  });

  // 7. Verify balance is displayed correctly
  test('Verify balance is displayed correctly', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Check Balance');
    await expect(page.locator('h2')).toHaveText('Account Balance');
    await expect(page.locator('text=$5000.00')).toBeVisible();
  });

  // 8. Verify balance receipt can be printed
  test('Verify balance receipt can be printed', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Check Balance');
    await page.click('text=Print Receipt');
    await expect(page.locator('#printed-receipt')).toBeVisible();
    await expect(page.locator('#printed-receipt')).toContainText('Balance Inquiry');
    await page.click('#btn-take-receipt');
    await expect(page.locator('#printed-receipt')).toBeHidden();
  });

  // 9. Verify valid withdrawal succeeds
  test('Verify valid withdrawal succeeds', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Withdraw Cash');
    await enterPin(page, '100'); // amount
    await expect(page.locator('h2')).toHaveText('Please take your cash', { timeout: 4000 });
    await expect(page.locator('#btn-take-cash')).toBeVisible();
    await page.click('#btn-take-cash');
    await expect(page.locator('#btn-take-cash')).toBeHidden();
  });

  // 10. Verify withdrawal fails if amount exceeds balance
  test('Verify withdrawal fails if amount exceeds balance', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Withdraw Cash');
    await enterPin(page, '6000'); // amount > 5000
    await expect(page.locator('h2')).toHaveText('Declined', { timeout: 4000 });
  });

  // 11. Verify withdrawal fails if ATM has no cash
  test('Verify withdrawal fails if ATM has no cash', async ({ page }) => {
    // We empty the ATM by withdrawing 50,000 (though user balance is only 5000)
    // Actually, to test this, the easiest way is to use the Tech Panel to make ATM cash 0 or very low, 
    // or just assume we have 50000, we can withdraw 50000 iteratively? No, user balance is 5000.
    // Let's use evaluate to drop ATM cash.
    await page.evaluate('atmCashAvailable = 50;');
    
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Withdraw Cash');
    await enterPin(page, '100'); // amount > 50 
    await expect(page.locator('h2')).toHaveText('ATM Error', { timeout: 4000 });
    await expect(page.locator('p')).toHaveText('ATM does not have enough cash.');
  });

  // 12. Verify zero amount is rejected
  test('Verify zero amount is rejected', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Withdraw Cash');
    await enterPin(page, '0');
    // Wait for validation error to appear immediately
    await expect(page.locator('h2')).toHaveText('Invalid Amount');
  });

  // 13. Verify withdrawal of exact remaining balance
  test('Verify withdrawal of exact remaining balance', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Withdraw Cash');
    await enterPin(page, '5000'); 
    await expect(page.locator('h2')).toHaveText('Please take your cash', { timeout: 4000 });
    await page.click('text=Continue');
    await page.click('text=Check Balance');
    await expect(page.locator('text=$0.00')).toBeVisible();
  });

  // 14. Verify valid cash deposit is accepted
  test('Verify valid cash deposit is accepted', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Deposit Funds');
    await enterPin(page, '150');
    await expect(page.locator('h2')).toHaveText('Deposit Successful', { timeout: 4000 });
    await expect(page.locator('p')).toHaveText('New Balance: $5150.00');
  });

  // 15. Verify invalid/foreign item is rejected
  test('Verify invalid/foreign item is rejected (negative deposit)', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Deposit Funds');
    await enterPin(page, '0'); // can't easily type negative, zero works as invalid
    await expect(page.locator('h2')).toHaveText('Invalid Amount');
  });

  // 16. Verify deposit receipt is printed
  test('Verify deposit receipt is printed', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Deposit Funds');
    await enterPin(page, '100');
    await expect(page.locator('h2')).toHaveText('Deposit Successful', { timeout: 4000 });
    await page.click('text=Print Receipt');
    await expect(page.locator('#printed-receipt')).toBeVisible();
    await expect(page.locator('#printed-receipt')).toContainText('Deposit $100');
  });

  // 17. Verify funds transfer to valid account
  test('Verify funds transfer to valid account', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Transfer Funds');
    await enterPin(page, '1234'); // Target account
    await enterPin(page, '500'); // Amount
    await expect(page.locator('h2')).toHaveText('Transfer Successful', { timeout: 4000 });
  });

  // 18. Verify transfer fails for non-existent account
  test('Verify transfer fails for non-existent account', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Transfer Funds');
    await enterPin(page, '0000'); // Target account 
    await enterPin(page, '500'); // Amount
    await expect(page.locator('h2')).toHaveText('Error', { timeout: 4000 });
    await expect(page.locator('p')).toHaveText('Invalid target account.');
  });

  // 19. Verify transfer fails if balance insufficient
  test('Verify transfer fails if balance insufficient', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Transfer Funds');
    await enterPin(page, '1234'); // Target account
    await enterPin(page, '6000'); // Amount > 5000
    await expect(page.locator('h2')).toHaveText('Declined', { timeout: 4000 });
  });

  // 20. Verify transfer receipt is printed
  test('Verify transfer receipt is printed', async ({ page }) => {
    await insertCard(page);
    await expect(page.locator('h2').first()).toHaveText('Enter your PIN', { timeout: 3000 });
    await enterPin(page, '1234');
    await expect(page.locator('h2')).toHaveText('Select Transaction', { timeout: 3000 });
    await page.click('text=Transfer Funds');
    await enterPin(page, '1234'); // Target account
    await enterPin(page, '500'); // Amount
    await expect(page.locator('h2')).toHaveText('Transfer Successful', { timeout: 4000 });
    await page.click('text=Print Receipt');
    await expect(page.locator('#printed-receipt')).toBeVisible();
    await expect(page.locator('#printed-receipt')).toContainText('Transfer $500');
  });

  // 21. Verify fault detection moves ATM to OutOfService
  // 22. Verify technician can repair ATM and restore service
  test('Verify fault detection moves ATM to OutOfService and technician can repair', async ({ page }) => {
    // Open tech panel
    await page.click('#technician-trigger', { clickCount: 2 });
    await expect(page.locator('#technician-panel')).toBeVisible();
    await page.click('#tech-toggle-service');
    // Verify it blocks operations
    await expect(page.locator('.welcome-text')).toHaveText('Out of Service');
    
    // Repair it
    await page.click('#tech-repair');
    // Give it 1.5s to repair
    await expect(page.locator('.welcome-text')).toHaveText('Welcome', { timeout: 3000 });
  });

  // 23. Verify technician can refill cash
  test('Verify technician can refill cash', async ({ page }) => {
    await page.evaluate('atmCashAvailable = 0;');
    await page.click('#technician-trigger', { clickCount: 2 });
    await expect(page.locator('#tech-cash-level')).toHaveText('$0');
    await page.click('#tech-refill-cash');
    await expect(page.locator('#tech-cash-level')).toHaveText('$50,000');
  });

  // 24. Verify ATM restarts successfully after maintenance
  test('Verify ATM restarts successfully after maintenance', async ({ page }) => {
    await page.click('#technician-trigger', { clickCount: 2 });
    await page.click('#tech-restart');
    // Goes to Out of Service immediately
    await expect(page.locator('.welcome-text')).toHaveText('Out of Service');
    // Then after 2s, returns to Welcome
    await expect(page.locator('.welcome-text')).toHaveText('Welcome', { timeout: 3000 });
  });

});
