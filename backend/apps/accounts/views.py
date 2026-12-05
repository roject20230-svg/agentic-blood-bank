from rest_framework import generics

from .serializers import MeSerializer


class MeView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /api/me/ — the logged-in user's own profile.

    The frontend uses `role` to route to the right dashboard.
    """

    serializer_class = MeSerializer

    def get_object(self):
        return self.request.user
