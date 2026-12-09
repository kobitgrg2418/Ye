class NotFoundError(Exception):
    pass


class RuleError(Exception):
    """A business rule failed; reported to the form as a field error."""

    def __init__(self, message: str, path: str):
        super().__init__(message)
        self.path = path
