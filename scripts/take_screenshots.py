#!/usr/bin/env python3
"""Take screenshots of the branded pitch at desktop and mobile sizes."""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

PITCH = Path('/tmp/insiyab-pitch.VoNQr3')
SHOTS = Path('/tmp/pitch-shots')
SHOTS.mkdir(exist_ok=True)

def shot(page, name):
    p = str(SHOTS / f"{name}.png")
    page.screenshot(path=p, full_page=False)
    print(f"Screenshot: {p}")

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--use-angle=metal'])

    # Desktop 1440x900
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    page = ctx.new_page()
    page.goto(PITCH.as_uri() + '/index.html')

    # Wait ~400ms to catch splash layer
    page.wait_for_timeout(400)
    shot(page, 'desktop-splash-400ms')

    # Wait for splash to clear (1.4s total) - but we can't use sessionStorage skip here
    page.wait_for_timeout(1200)
    shot(page, 'desktop-hero')

    # Scroll to problem section
    page.evaluate("document.getElementById('problem').scrollIntoView()")
    page.wait_for_timeout(500)
    shot(page, 'desktop-problem-opener')

    # Scroll to answer section
    page.evaluate("document.getElementById('answer').scrollIntoView()")
    page.wait_for_timeout(300)
    shot(page, 'desktop-answer')

    # Scroll to forecast section
    page.evaluate("document.getElementById('forecast').scrollIntoView()")
    page.wait_for_timeout(300)
    shot(page, 'desktop-forecast')

    ctx.close()

    # Mobile 390x844
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    page = ctx.new_page()
    page.goto(PITCH.as_uri() + '/index.html')
    page.wait_for_timeout(1600)  # skip splash
    shot(page, 'mobile-hero')

    page.evaluate("document.getElementById('problem').scrollIntoView()")
    page.wait_for_timeout(400)
    shot(page, 'mobile-problem')

    ctx.close()
    b.close()

print("ALL SCREENSHOTS DONE")
