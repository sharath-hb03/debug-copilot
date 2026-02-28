import json
import re
import urllib.request
import urllib.error

from django.conf import settings
from django.contrib.auth import login, authenticate
from django.contrib.auth.decorators import login_required
from django.contrib.auth.forms import UserCreationForm, AuthenticationForm
from django.contrib.auth.models import User
from django.http import JsonResponse
from django.shortcuts import render, redirect, get_object_or_404
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from .models import Conversation, Message
import logging
logger = logging.getLogger(__name__)
logger.error(f"API KEY: {settings.GROQ_API_KEY[:8]}")

def signup_view(request):
    if request.user.is_authenticated:
        return redirect('home')

    error = None
    if request.method == 'POST':
        email = request.POST.get('email', '').strip()
        password1 = request.POST.get('password1', '')
        password2 = request.POST.get('password2', '')

        if not email or not password1:
            error = 'Email and password are required.'
        elif password1 != password2:
            error = 'Passwords do not match.'
        elif User.objects.filter(username=email).exists():
            error = 'An account with this email already exists.'
        elif len(password1) < 8:
            error = 'Password must be at least 8 characters.'
        else:
            user = User.objects.create_user(username=email, email=email, password=password1)
            login(request, user)
            return redirect('home')

    return render(request, 'registration/signup.html', {'error': error})


def login_view(request):
    if request.user.is_authenticated:
        return redirect('home')

    error = None
    if request.method == 'POST':
        email = request.POST.get('email', '').strip()
        password = request.POST.get('password', '')
        user = authenticate(request, username=email, password=password)
        if user:
            login(request, user)
            return redirect(request.GET.get('next', 'home'))
        else:
            error = 'Invalid email or password.'

    return render(request, 'registration/login.html', {'error': error})


@login_required
def home(request):
    conversations = Conversation.objects.filter(user=request.user)
    return render(request, 'core/home.html', {'conversations': conversations})


@login_required
def conversation_view(request, pk):
    conversation = get_object_or_404(Conversation, pk=pk, user=request.user)
    conversations = Conversation.objects.filter(user=request.user)
    messages = conversation.messages.all()
    return render(request, 'core/home.html', {
        'conversations': conversations,
        'active_conversation': conversation,
        'messages': messages,
    })


@login_required
@require_POST
def new_conversation(request):
    conversation = Conversation.objects.create(user=request.user)
    return JsonResponse({'id': conversation.pk})


@login_required
@require_POST
def delete_conversation(request, pk):
    conversation = get_object_or_404(Conversation, pk=pk, user=request.user)
    conversation.delete()
    return JsonResponse({'ok': True})


@login_required
@require_POST
def debug_code(request):
    data = json.loads(request.body)
    code = data.get('code', '').strip()
    language = data.get('language', 'auto')
    conversation_id = data.get('conversation_id')

    if not code:
        return JsonResponse({'error': 'No code provided.'}, status=400)

    if conversation_id:
        conversation = get_object_or_404(Conversation, pk=conversation_id, user=request.user)
    else:
        title = code[:60].strip().replace('\n', ' ')
        conversation = Conversation.objects.create(user=request.user, title=title)

    Message.objects.create(conversation=conversation, role=Message.ROLE_USER, content=code)

    lang_hint = f" The code appears to be written in {language}." if language != 'auto' else ''
    system_prompt = (
        "You are a senior software engineer and debugging specialist. "
        "When given code, analyze it thoroughly and return a JSON response only — no markdown, no extra text, just raw JSON. "
        "The JSON must have these exact keys: "
        "\"issues\" (array of objects with \"title\" and \"description\"), "
        "\"root_cause\" (string), "
        "\"fixed_code\" (string), "
        "\"improvements\" (array of strings), "
        "\"edge_cases\" (array of strings). "
        "Be precise. Be direct. If the code has no bugs, say so in root_cause and return the original code in fixed_code."
    )

    user_prompt = f"Debug this code:{lang_hint}\n\n{code}"

    payload = {
        "model": settings.GROQ_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.2,
    }

    try:
        req = urllib.request.Request(
            "https://api.groq.com/openai/v1/chat/completions",
            data=json.dumps(payload).encode(),
            headers={
                "Authorization": f"Bearer {settings.GROQ_API_KEY}",
                "Content-Type": "application/json",
                "User-Agent": "Mozilla/5.0",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            result = json.loads(resp.read().decode())

        raw = result['choices'][0]['message']['content'].strip()

        raw = re.sub(r'^```(?:json)?\s*', '', raw)
        raw = re.sub(r'\s*```$', '', raw)

        parsed = json.loads(raw)

    except urllib.error.HTTPError as e:
        body = e.read().decode()
        print("GROQ ERROR:", e.code, body)
        return JsonResponse({'error': f'API error: {e.code}', 'detail': body}, status=502)
    except json.JSONDecodeError:
        parsed = {
            'issues': [{'title': 'Parse error', 'description': 'The AI returned an unexpected format.'}],
            'root_cause': raw,
            'fixed_code': code,
            'improvements': [],
            'edge_cases': [],
        }
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)

    Message.objects.create(
        conversation=conversation,
        role=Message.ROLE_ASSISTANT,
        content=json.dumps(parsed),
    )

    if conversation.messages.filter(role=Message.ROLE_USER).count() == 1:
        conversation.title = code[:60].strip().replace('\n', ' ')
        conversation.save()

    return JsonResponse({
        'conversation_id': conversation.pk,
        'result': parsed,
    })
