"""Independent OULAD temporal sensitivity analysis. Writes aggregate results only."""
import hashlib
import json
from zipfile import ZipFile
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import roc_auc_score
from src.risk import ROOT, KEY, TARGET, build_window, metrics, SEED
from src.datasets import SOURCES


def eligible(frame, day):
    end = frame.date_unregistration
    return frame.loc[frame.date_registration.le(0) & (end.isna() | end.ge(day))].copy()


def interval(ids, y, p):
    codes = pd.factorize(ids)[0]
    groups = codes.max() + 1
    rng = np.random.default_rng(SEED)
    scores = []
    for _ in range(1000):
        weights = np.bincount(rng.integers(groups, size=groups), minlength=groups)[codes]
        scores.append(roc_auc_score(y, p, sample_weight=weights))
    return np.quantile(scores, [.025, .975]).tolist()


def run():
    archive = ROOT / 'data/oulad.zip'
    with archive.open('rb') as stream:
        assert hashlib.file_digest(stream, 'sha256').hexdigest() == SOURCES[0][2]
    with ZipFile(archive) as z:
        def read(name, cols):
            key = next(k for k in z.namelist() if k.split('/')[-1] == name + '.csv')
            with z.open(key) as stream:
                return pd.read_csv(stream, usecols=cols, na_values=['?'])
        students = read('studentInfo', KEY + ['final_result']).merge(
            read('studentRegistration', KEY + ['date_registration','date_unregistration']),
            on=KEY, validate='one_to_one')
        activity = read('studentVle', KEY + ['date','sum_click','id_site'])
        submissions = read('studentAssessment', ['id_student','id_assessment','date_submitted','is_banked']).merge(
            read('assessments', KEY[:2]+['id_assessment']), on='id_assessment', validate='many_to_one')
    features = ['clicks','active_days','sites','submitted','last_submission_day']
    results = []
    for day in (14,28):
        cohort = eligible(students, day)
        frame = build_window(cohort, activity, submissions, day)
        test = frame[frame.code_presentation.eq('2014J')]
        # Restrict training to 2013, avoiding overlapping 2014B courses.
        train = frame[frame.code_presentation.isin(['2013B','2013J']) &
                      ~frame.id_student.isin(test.id_student)]
        assert not set(train.id_student) & set(test.id_student)
        model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=500))
        model.fit(train[features], train.final_result.map(TARGET))
        p = model.predict_proba(test[features])[:,1]
        y = test.final_result.map(TARGET).to_numpy()
        flag = p >= .5
        results.append(dict(day=day, train=len(train), test_students=test.id_student.nunique(),
            positives=int(y.sum()), flagged=int(flag.sum()), caught=int(y[flag].sum()),
            missed=int(y[~flag].sum()), false_alerts=int((1-y[flag]).sum()),
            auc_ci95=interval(test.id_student,y,p), **metrics(y,p)))
    output = dict(archive_sha256=SOURCES[0][2], model='Logistic Regression', seed=SEED,
                  training=['2013B','2013J'], test='2014J', threshold=.5, results=results)
    (ROOT/'evaluation/temporal_audit.json').write_text(json.dumps(output,indent=2)+'\n')


if __name__ == '__main__':
    run()
