"""No model has been approved for operational decisions."""


def status(target):
    units = {"price": "INR/kg", "demand": "kg", "quality_loss": "fraction"}
    return dict(
        target=target,
        unit=units[target],
        available=False,
        value=None,
        interval=None,
        model_version=None,
        data_age=None,
        reason="No approved model or validated local labels",
    )
