from django.urls import path
from django.contrib.auth.views import LogoutView
from . import views

urlpatterns = [
    path('', views.home, name='home'),
    path('signup/', views.signup_view, name='signup'),
    path('login/', views.login_view, name='login'),
    path('logout/', LogoutView.as_view(), name='logout'),
    path('c/<int:pk>/', views.conversation_view, name='conversation'),
    path('api/new-conversation/', views.new_conversation, name='new_conversation'),
    path('api/delete-conversation/<int:pk>/', views.delete_conversation, name='delete_conversation'),
    path('api/debug/', views.debug_code, name='debug_code'),
]
