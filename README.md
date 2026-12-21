# Krikbuzz Live

Krikbuzz Live is a modern, mobile-first, AI-powered real-time cricket match centre designed to bring cricket fans closer to every moment of the game.

The platform delivers continuously updating live scorecards, ball-by-ball commentary, real-time match events, interactive fan predictions, leaderboards, and live fan conversations through a responsive web application.

Unlike traditional score-checking applications, Krikbuzz Live combines real-time communication technology with AI-powered cricket insights to create an interactive match-watching experience.

## Core Features

- **Live Cricket Scoreboard:** Continuously updated runs, wickets, overs, run rate, batting statistics and bowling information.
- **Real-Time Ball-by-Ball Feed:** Instant delivery updates powered by native WebSockets.
- **Automatic Match Simulation:** An always-running demo cricket match that generates realistic delivery events.
- **Reliable Reconnection:** Sequence-based event tracking and replay so users can recover missed deliveries after network interruptions.
- **User Authentication:** Secure signup, login and role-based access control for fans and administrators.
- **AI Cricket Commentary:** Automatically generated contextual commentary for individual deliveries.
- **Fan Predictions:** Predict the runs scored in the upcoming over using three scoring categories: 0–5, 6–10 and 11+.
- **Live Leaderboard:** Points-based rankings calculated from prediction accuracy.
- **Realtime Fan Chat:** Interactive match-based conversations with rate limiting and AI-powered moderation.
- **Ask the Match:** An AI assistant that answers cricket-related questions using stored match statistics and refuses unsupported answers.
- **Responsive Experience:** Designed for mobile phones, tablets and desktop screens.

## Technology Stack

The intended architecture uses:

**Frontend**
- React
- TypeScript
- Vite
- React Router
- TanStack Query
- Native WebSocket API
- Responsive CSS

**Backend**
- Node.js
- Express.js
- TypeScript
- PostgreSQL
- Native WebSockets using the `ws` library
- JWT authentication
- Zod validation

**AI Integration**
- Google Gemini API
- AI-generated cricket commentary
- Data-grounded match question answering
- AI-powered chat moderation

**Infrastructure**
- PostgreSQL for persistent storage
- Redis Pub/Sub for optional multi-instance scaling
- Git and GitHub for version control
- Persistent hosting with WebSocket support

## Architecture

Krikbuzz Live follows a modular full-stack architecture consisting of a React frontend, REST API, PostgreSQL database, real-time WebSocket communication layer and AI service integrations.

The backend acts as the authoritative source for match events, scoring, predictions, user access and leaderboard calculations.

Every cricket delivery is stored with a unique increasing sequence number before being broadcast to connected clients. Reconnecting clients use their last received sequence number to retrieve missed deliveries in the correct order.

AI processing runs asynchronously wherever possible to prevent external AI service latency from delaying live match updates.

## Project Goal

The goal is to create a reliable, scalable and interactive cricket experience that combines real-time engineering, full-stack development, persistent data management and practical AI integration.

This project is being developed as part of **AccioJob India AI Open 2026 – Full Stack Developer, Build Track**.

## Important

Document implemented features, actual installation instructions, API endpoints, environment variables, tests and deployment details based on the real project source code.

Clearly identify incomplete features and avoid claiming that unverified functionality or performance targets have been achieved.
