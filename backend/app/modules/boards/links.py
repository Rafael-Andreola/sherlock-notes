from collections.abc import Iterable


LINK_FIELDS = ("target_id", "from_id", "to_id")


def with_dependents(contents: Iterable[tuple[str, dict]], element_id: str) -> set[str]:
    """Return the element and all that goes with it: its pins, their strings and linked arrows."""
    contents = list(contents)
    ids = {element_id}
    previous_size = 0
    while len(ids) != previous_size:
        previous_size = len(ids)
        ids.update(
            other_id
            for other_id, content in contents
            if any(content.get(field) in ids for field in LINK_FIELDS)
        )
    return ids
