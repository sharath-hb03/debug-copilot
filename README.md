# Debug Copilot

AI-powered debugging assistant. Paste code, get structured analysis: issues found, root cause, fixed code, improvements, and edge cases.

## Setup

```bash
cd debug_copilot
pip install -r requirements.txt
add .env variables
```

Edit `.env` and set your `GROQ_API_KEY`.

```bash
python manage.py migrate
python manage.py runserver
```

Open http://localhost:8000, create an account, and start debugging.

## Environment variables

`SECRET_KEY` = Django secret key 
`DEBUG` = `True` for dev, `False` for prod 
`ALLOWED_HOSTS` = Comma-separated hostnames 
`GROQ_API_KEY` = Your Groq API key 
`GROQ_MODEL` = (default: `llama-3.3-70b-versatile`) 

