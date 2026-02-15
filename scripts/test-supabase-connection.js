/**
 * Test Supabase Connection
 * Run this to diagnose network connectivity issues
 * 
 * Usage: node scripts/test-supabase-connection.js
 */

const supabaseUrl = 'https://lefashqemgxgnksrrcuv.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxlZmFzaHFlbWd4Z25rc3JyY3V2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjAxNjI3NzgsImV4cCI6MjA3NTczODc3OH0.PTFHIGjSITnNnvd5tgb-AiMnGphI0m-HMdIp1Wu6pSQ';


// Test 1: Basic network connectivity
fetch('https://www.google.com')

// Test 2: Ping Supabase
fetch(supabaseUrl)
  .then(response => {
  })
  .catch(err => {
  });

// Test 3: Test Supabase REST API
fetch(`${supabaseUrl}/rest/v1/`, {
  headers: {
    'apikey': supabaseAnonKey,
    'Authorization': `Bearer ${supabaseAnonKey}`
  }
})
  .then(response => {
    return response.text();
  })
  .then(text => {
  })
  .catch(err => {
  });

// Test 4: Test a simple query
setTimeout(() => {
  fetch(`${supabaseUrl}/rest/v1/routines?select=id&limit=1`, {
    headers: {
      'apikey': supabaseAnonKey,
      'Authorization': `Bearer ${supabaseAnonKey}`,
      'Content-Type': 'application/json'
    }
  })
    .then(response => {
      return response.json();
    })
    .then(data => {
    })
    .catch(err => {
    });
}, 2000);
