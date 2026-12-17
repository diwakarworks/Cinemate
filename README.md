# Cinemate

Cinemate is a full-stack movie discovery and tracking platform inspired by Letterboxd. It helps users discover films and TV shows, maintain a personal watchlist, rate and review titles, and keep a movie diary. It also includes a conversational RAG feature that can answer questions using a user's diary entries.

## Features

- Discover movies and TV shows using TMDB data.
- Search and explore title details.
- Maintain a personal watchlist and track viewing activity.
- Rate titles and write reviews or diary entries.
- Receive personalized recommendations.
- Ask questions about diary entries through a RAG-powered chatbot.
- Store application and diary data in MongoDB.

## Tech Stack

- **Frontend:** React.js
- **Backend:** Node.js, Express.js
- **Database:** MongoDB
- **Movie data:** TMDB API
- **AI / RAG:** OpenRouter embeddings  MongoDB Vector Search
- **Vector index:** MongoDB `movie_embedding_index` (diary entries collection)

## Getting Started

### Prerequisites

- Node.js and npm
- MongoDB database
- TMDB API access
- OpenRouter API access for the diary RAG feature

### Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/diwakarworks/Cinemate.git
   cd Cinemate
   ```

2. Install dependencies in the frontend and backend directories:

   ```bash
   npm install
   ```

   If the frontend and backend are separate applications, run the command in each application directory.

3. Configure the environment variables required by the frontend and backend. Add your MongoDB connection string, TMDB credentials, and OpenRouter API key in the appropriate environment files. Do not commit secrets.

4. Start the frontend and backend using the scripts defined in their respective `package.json` files.


