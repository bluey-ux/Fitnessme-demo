# FitnessMe

A simple, no-login wellness dashboard built with HTML, CSS and JavaScript.

## Current tools

- **Step counter:** estimates steps using the phone's motion sensor while the page is open and counting is active. The count is saved for the current day.
- **Heart rate:** connects to a compatible Bluetooth Low Energy monitor using the standard Heart Rate Service.
- **Water reminder:** counts glasses of water and can send browser notifications while the page remains open.

## Run it

Open the hosted HTTPS version in a supported mobile browser. Device sensors and Bluetooth require browser support and, in some cases, user permission.

## Important limitations

- The step counter is an experimental estimate based on accelerometer movement. It may miss steps or count other phone movement. It is not as reliable as a dedicated pedometer or health app.
- Live heart-rate readings require a Bluetooth Low Energy device that implements the standard Heart Rate Service. A phone browser cannot reliably measure heart rate by itself.
- Web Bluetooth is not supported in every browser and requires HTTPS and an explicit device-selection action.
- Browser notifications require permission and generally work only while the page remains open.
- This is a personal wellness tracker, not a medical device. Do not use readings to diagnose or make health decisions.

## Built with

HTML, CSS and vanilla JavaScript.
