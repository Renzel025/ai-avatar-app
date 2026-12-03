# AI Avatar Profile Assistant (this website)

The site you are on now: a personal profile page where a talking robot avatar answers
questions about my work. Ask by typing or by voice, and it replies out loud using only
what is written in my profile and project write-ups. If the answer is not there, it says
so instead of guessing.

It is a small RAG pipeline with no vector database. Project notes are split into chunks
and embedded locally with Transformers.js, then each question is matched against them by
cosine similarity and the best matches are added to the prompt. Claude answers, with Groq
as the fallback if Claude is unavailable.

The backend is one Node.js and Express app that runs unchanged on my laptop and on Vercel.
Voice comes from ElevenLabs when configured and the browser's Web Speech API otherwise.
The frontend is plain HTML, CSS and JavaScript with no framework.
